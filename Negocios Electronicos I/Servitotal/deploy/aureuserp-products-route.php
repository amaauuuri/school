<?php

/**
 * Endpoint de upsert de productos: Servitotal -> AureusERP.
 *
 * Dónde pegarlo:
 *   /var/www/aureuserp/routes/api.php
 *
 * Importante:
 *   - Mantén tu middleware VerifyApiKey y tu prefijo /api/v1 existentes.
 *   - Reemplaza únicamente el closure actual de POST /products por el de abajo.
 *   - En AureusERP/Webkul NO existe Webkul\Product\Repositories\ProductRepository
 *     (esa clase es de Bagisto). El equivalente nativo es Webkul\Product\Models\Product,
 *     que es exactamente lo que usa Webkul\Product\Http\Controllers\API\V1\ProductController@store.
 *   - `products_products` exige uom_id, uom_po_id y category_id. Este endpoint los
 *     resuelve automáticamente (Unidades, categoría del payload o la primera del ERP).
 *   - `externalId` se guarda en `barcode` y `sku` en `reference`, para que el producto
 *     sea visible y buscable en Filament.
 */

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\ValidationException;
use Webkul\Product\Models\Product;

Route::middleware([\App\Http\Middleware\VerifyApiKey::class])
    ->prefix('v1')
    ->group(function () {
        Route::post('/products', function (Request $request) {
            $startedAt = microtime(true);
            $externalId = null;

            try {
                $data = $request->validate([
                    'externalId'     => ['required', 'string', 'max:255'],
                    'name'           => ['required', 'string', 'max:255'],
                    'sku'            => ['nullable', 'string', 'max:255'],
                    'description'    => ['nullable', 'string'],
                    'unitPriceCents' => ['nullable', 'numeric', 'min:0'],
                    'priceCents'     => ['nullable', 'numeric', 'min:0'],
                    'price'          => ['nullable', 'numeric', 'min:0'],
                    'available'      => ['nullable', 'boolean'],
                    'category'       => ['nullable', 'string', 'max:255'],
                    'category_id'    => ['nullable', 'integer', 'exists:products_categories,id'],
                    'company_id'     => ['nullable', 'integer', 'exists:companies,id'],
                    'uom_id'         => ['nullable', 'integer', 'exists:unit_of_measures,id'],
                ]);

                $externalId = trim($data['externalId']);
                $sku = trim((string) ($data['sku'] ?? '')) ?: $externalId;

                $price = 0.0;
                if (isset($data['unitPriceCents'])) {
                    $price = round(((float) $data['unitPriceCents']) / 100, 4);
                } elseif (isset($data['priceCents'])) {
                    $price = round(((float) $data['priceCents']) / 100, 4);
                } elseif (isset($data['price'])) {
                    $price = round((float) $data['price'], 4);
                }

                $available = array_key_exists('available', $data)
                    ? (bool) $data['available']
                    : true;

                /*
                 * La API usa API Key (no sesión). Autenticamos una sola vez al
                 * primer usuario para que creator_id/auditoría de Webkul queden
                 * con un usuario válido durante esta request.
                 */
                $apiUserId = DB::table('users')->orderBy('id')->value('id');
                if ($apiUserId) {
                    Auth::onceUsingId($apiUserId);
                }

                [$product, $created, $categoryId, $uomId, $companyId] = DB::transaction(
                    function () use ($data, $externalId, $sku, $price, $available) {
                        $userId = DB::table('users')->orderBy('id')->value('id');

                        $categoryId = $data['category_id'] ?? null;

                        if (! $categoryId && ! empty($data['category'])) {
                            $categoryName = trim($data['category']);

                            $categoryId = DB::table('products_categories')
                                ->whereRaw('LOWER(name) = ?', [mb_strtolower($categoryName)])
                                ->orderBy('id')
                                ->value('id');

                            if (! $categoryId) {
                                $categoryId = DB::table('products_categories')->insertGetId([
                                    'name'        => $categoryName,
                                    'full_name'   => $categoryName,
                                    'parent_path' => '/',
                                    'parent_id'   => null,
                                    'creator_id'  => $userId,
                                    'created_at'  => now(),
                                    'updated_at'  => now(),
                                ]);
                            }
                        }

                        if (! $categoryId) {
                            $categoryId = DB::table('products_categories')
                                ->orderBy('id')
                                ->value('id');
                        }

                        if (! $categoryId) {
                            $categoryId = DB::table('products_categories')->insertGetId([
                                'name'        => 'All',
                                'full_name'   => 'All',
                                'parent_path' => '/',
                                'parent_id'   => null,
                                'creator_id'  => $userId,
                                'created_at'  => now(),
                                'updated_at'  => now(),
                            ]);
                        }

                        $uomId = $data['uom_id'] ?? DB::table('unit_of_measures')
                            ->whereNull('deleted_at')
                            ->whereRaw('LOWER(name) = ?', ['units'])
                            ->orderBy('id')
                            ->value('id');

                        $uomId = $uomId ?: DB::table('unit_of_measures')
                            ->whereNull('deleted_at')
                            ->orderBy('id')
                            ->value('id');

                        if (! $uomId) {
                            throw new RuntimeException(
                                'No hay unidades de medida (unit_of_measures). Ejecuta el seeder de UOM de AureusERP.'
                            );
                        }

                        $companyId = $data['company_id'] ?? DB::table('companies')
                            ->whereNull('deleted_at')
                            ->orderBy('id')
                            ->value('id');

                        if (! $companyId) {
                            throw new RuntimeException(
                                'No hay compañías (companies). Ejecuta el seeder de compañía de AureusERP.'
                            );
                        }

                        $attributes = [
                            'type'             => 'goods',
                            'name'             => trim($data['name']),
                            'reference'        => $sku,
                            'barcode'          => $externalId,
                            'price'            => $price,
                            'cost'             => 0,
                            'description'      => $data['description'] ?? null,
                            'description_sale' => $data['description'] ?? null,
                            'enable_sales'     => $available,
                            'enable_purchase'  => true,
                            'is_favorite'      => false,
                            'is_configurable'  => false,
                            'images'           => [],
                            'uom_id'           => $uomId,
                            'uom_po_id'        => $uomId,
                            'category_id'      => $categoryId,
                            'company_id'       => $companyId,
                        ];

                        $product = Product::withoutGlobalScopes()
                            ->withTrashed()
                            ->where(function ($query) use ($sku, $externalId) {
                                $query->where('reference', $sku)
                                    ->orWhere('barcode', $externalId);
                            })
                            ->orderBy('id')
                            ->first();

                        $created = false;

                        if ($product) {
                            if ($product->trashed()) {
                                $product->restore();
                            }

                            $product->fill($attributes);
                            $product->save();
                        } else {
                            $product = Product::create($attributes);
                            $created = true;
                        }

                        return [$product, $created, $categoryId, $uomId, $companyId];
                    }
                );

                Log::info('AureusERP product synced from Servitotal', [
                    'product_id'  => $product->id,
                    'external_id' => $externalId,
                    'reference'   => $product->reference,
                    'created'     => $created,
                    'duration_ms' => (int) round((microtime(true) - $startedAt) * 1000),
                    'idempotency' => $request->header('Idempotency-Key'),
                ]);

                return response()->json([
                    'status'  => 'success',
                    'message' => $created
                        ? 'Product created successfully.'
                        : 'Product updated successfully.',
                    'data'    => [
                        'productId'   => $product->id,
                        'product_id'  => $product->id,
                        'id'          => $product->id,
                        'externalId'  => $externalId,
                        'sku'         => $product->reference,
                        'reference'   => $product->reference,
                        'barcode'     => $product->barcode,
                        'name'        => $product->name,
                        'price'       => (float) $product->price,
                        'priceCents'  => (int) round(((float) $product->price) * 100),
                        'categoryId'  => $categoryId,
                        'category_id' => $categoryId,
                        'companyId'   => $companyId,
                        'company_id'  => $companyId,
                        'uomId'       => $uomId,
                        'uom_id'      => $uomId,
                        'created'     => $created,
                    ],
                ], 200);
            } catch (ValidationException $e) {
                Log::warning('AureusERP product sync validation failed', [
                    'external_id' => $externalId,
                    'errors'      => $e->errors(),
                    'payload'     => $request->all(),
                ]);

                return response()->json([
                    'status'  => 'error',
                    'message' => 'Validation failed.',
                    'errors'  => $e->errors(),
                ], 422);
            } catch (\Illuminate\Database\UniqueConstraintViolationException $e) {
                Log::error('AureusERP product sync unique conflict', [
                    'external_id' => $externalId,
                    'message'     => $e->getMessage(),
                    'payload'     => $request->all(),
                ]);

                return response()->json([
                    'status'  => 'error',
                    'message' => 'Conflicto de unicidad: el barcode/reference ya existe en otro producto.',
                    'error'   => config('app.debug') ? $e->getMessage() : null,
                ], 409);
            } catch (Throwable $e) {
                Log::error('AureusERP product sync failed', [
                    'external_id' => $externalId,
                    'message'     => $e->getMessage(),
                    'payload'     => $request->all(),
                    'file'        => $e->getFile(),
                    'line'        => $e->getLine(),
                    'trace'       => $e->getTraceAsString(),
                ]);

                return response()->json([
                    'status'  => 'error',
                    'message' => 'No se pudo sincronizar el producto en AureusERP.',
                    'error'   => config('app.debug') ? $e->getMessage() : null,
                ], 500);
            }
        });
    });
