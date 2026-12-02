<?php

/**
 * Servitotal -> AureusERP API (rutas para /var/www/aureuserp/routes/api.php).
 *
 * Incluye:
 *   POST /api/v1/products
 *   POST /api/v1/employees
 *   POST /api/v1/employees/{externalId}/attendance
 *   POST /api/v1/employees/{externalId}/shifts
 *   POST /api/v1/sales
 *   POST /api/v1/inventory/consume
 *   GET  /api/v1/inventory/stock
 *   GET  /api/v1/health
 *
 * Requiere:
 *   - Middleware VerifyApiKey existente.
 *   - Ejecutar la migración deploy/aureuserp-migrations/*.php
 *   - Tener instalados los plugins products, employees, sales, accounts,
 *     inventories y partners (los usa AureusERP internamente).
 */

use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use Webkul\Account\Enums\PaymentType;
use Webkul\Account\Facades\Account as AccountFacade;
use Webkul\Account\Models\Journal;
use Webkul\Account\Models\Move as AccountMove;
use Webkul\Account\Models\PaymentRegister;
use Webkul\Employee\Models\Employee;
use Webkul\Inventory\Models\Location;
use Webkul\Inventory\Models\ProductQuantity;
use Webkul\Inventory\Models\Warehouse;
use Webkul\Partner\Models\Partner;
use Webkul\Product\Models\Product;
use Webkul\Sale\Facades\SaleOrder as SaleOrderFacade;
use Webkul\Sale\Models\Order;

/*
|--------------------------------------------------------------------------
| Helpers de integración (idempotentes entre recargas)
|--------------------------------------------------------------------------
*/

if (! function_exists('servitotal_api_user_id')) {
    function servitotal_api_user_id(): ?int
    {
        static $resolved = false;
        static $userId = null;

        if (! $resolved) {
            $resolved = true;

            $userId = DB::table('users')->orderBy('id')->value('id');

            if ($userId) {
                Auth::onceUsingId((int) $userId);
            }
        }

        return $userId ? (int) $userId : null;
    }
}

if (! function_exists('servitotal_company_id')) {
    function servitotal_company_id(?int $preferred = null): int
    {
        $companyId = $preferred ?: DB::table('companies')
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->value('id');

        if (! $companyId) {
            throw new RuntimeException('No hay compañías (companies) en AureusERP. Ejecuta el seeder de compañía.');
        }

        return (int) $companyId;
    }
}

if (! function_exists('servitotal_category_id')) {
    function servitotal_category_id(?int $categoryId, ?string $categoryName, ?int $userId): int
    {
        if ($categoryId) {
            return (int) $categoryId;
        }

        if ($categoryName) {
            $found = DB::table('products_categories')
                ->whereRaw('LOWER(name) = ?', [mb_strtolower($categoryName)])
                ->orderBy('id')
                ->value('id');

            if ($found) {
                return (int) $found;
            }

            return (int) DB::table('products_categories')->insertGetId([
                'name'        => $categoryName,
                'full_name'   => $categoryName,
                'parent_path' => '/',
                'parent_id'   => null,
                'creator_id'  => $userId,
                'created_at'  => now(),
                'updated_at'  => now(),
            ]);
        }

        $found = DB::table('products_categories')->orderBy('id')->value('id');

        if ($found) {
            return (int) $found;
        }

        return (int) DB::table('products_categories')->insertGetId([
            'name'        => 'All',
            'full_name'   => 'All',
            'parent_path' => '/',
            'parent_id'   => null,
            'creator_id'  => $userId,
            'created_at'  => now(),
            'updated_at'  => now(),
        ]);
    }
}

if (! function_exists('servitotal_uom_id')) {
    function servitotal_uom_id(?int $uomId = null): int
    {
        if ($uomId) {
            return (int) $uomId;
        }

        $found = DB::table('unit_of_measures')
            ->whereNull('deleted_at')
            ->whereRaw('LOWER(name) = ?', ['units'])
            ->orderBy('id')
            ->value('id');

        $found = $found ?: DB::table('unit_of_measures')
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->value('id');

        if (! $found) {
            throw new RuntimeException('No hay unidades de medida (unit_of_measures). Ejecuta el seeder de UOM.');
        }

        return (int) $found;
    }
}

if (! function_exists('servitotal_partner_id')) {
    function servitotal_partner_id(int $companyId, ?int $userId, string $name = 'Servitotal POS'): int
    {
        $name = trim($name) ?: 'Servitotal POS';

        $partner = Partner::withoutGlobalScopes()
            ->withTrashed()
            ->where('name', $name)
            ->orderBy('id')
            ->first();

        if (! $partner) {
            $partner = Partner::create([
                'name'       => $name,
                'sub_type'   => 'customer',
                'company_id' => $companyId,
                'creator_id' => $userId,
            ]);
        } else {
            if ($partner->trashed()) {
                $partner->restore();
            }

            $partner->update([
                'company_id' => $companyId,
                'sub_type'   => 'customer',
            ]);
        }

        return (int) $partner->id;
    }
}

if (! function_exists('servitotal_payment_term_id')) {
    function servitotal_payment_term_id(int $companyId, ?int $userId): int
    {
        $termId = DB::table('accounts_payment_terms')
            ->whereNull('deleted_at')
            ->where(function ($query) use ($companyId) {
                $query->where('company_id', $companyId)->orWhereNull('company_id');
            })
            ->orderBy('id')
            ->value('id');

        if ($termId) {
            return (int) $termId;
        }

        return (int) DB::table('accounts_payment_terms')->insertGetId([
            'company_id'          => $companyId,
            'name'                => 'Immediate Payment',
            'display_on_invoice'  => true,
            'early_pay_discount'  => null,
            'early_discount'      => false,
            'discount_percentage' => 0,
            'discount_days'       => 0,
            'creator_id'          => $userId,
            'created_at'          => now(),
            'updated_at'          => now(),
        ]);
    }
}

if (! function_exists('servitotal_sale_tax_id')) {
    function servitotal_sale_tax_id(): ?int
    {
        // accounts_taxes no tiene softDeletes en todas las versiones de AureusERP,
        // por eso NO se filtra por deleted_at.
        $taxId = DB::table('accounts_taxes')
            ->where('type_tax_use', 'sale')
            ->where('is_active', true)
            ->where('amount', 16)
            ->orderBy('sort')
            ->orderBy('id')
            ->value('id');

        $taxId = $taxId ?: DB::table('accounts_taxes')
            ->where('type_tax_use', 'sale')
            ->where('is_active', true)
            ->orderBy('sort')
            ->orderBy('id')
            ->value('id');

        return $taxId ? (int) $taxId : null;
    }
}

if (! function_exists('servitotal_price_from_item')) {
    function servitotal_price_from_item(array $item): float
    {
        foreach (['unitPriceCents', 'priceCents'] as $key) {
            if (isset($item[$key])) {
                return round(((float) $item[$key]) / 100, 4);
            }
        }

        if (isset($item['price_unit'])) {
            return round((float) $item['price_unit'], 4);
        }

        if (isset($item['price'])) {
            return round((float) $item['price'], 4);
        }

        return 0.0;
    }
}

if (! function_exists('servitotal_quantity_from_item')) {
    function servitotal_quantity_from_item(array $item): float
    {
        return (float) ($item['quantity'] ?? $item['product_qty'] ?? 0);
    }
}

if (! function_exists('servitotal_find_product')) {
    function servitotal_find_product(array $item): ?Product
    {
        $productId = $item['product_id'] ?? null;

        if ($productId) {
            $product = Product::withoutGlobalScopes()->withTrashed()->find($productId);

            if ($product) {
                return $product;
            }
        }

        $externalId = trim((string) ($item['productExternalId'] ?? $item['externalId'] ?? ''));
        $sku = trim((string) ($item['sku'] ?? $item['reference'] ?? ''));

        if ($externalId === '' && $sku === '') {
            return null;
        }

        return Product::withoutGlobalScopes()
            ->withTrashed()
            ->where(function ($query) use ($externalId, $sku) {
                if ($externalId !== '') {
                    $query->where('barcode', $externalId);
                }

                if ($sku !== '') {
                    $externalId !== ''
                        ? $query->orWhere('reference', $sku)
                        : $query->where('reference', $sku);
                }
            })
            ->orderBy('id')
            ->first();
    }
}

if (! function_exists('servitotal_resolve_product')) {
    function servitotal_resolve_product(
        array $item,
        int $companyId,
        int $categoryId,
        int $uomId,
        ?int $userId
    ): Product {
        $product = servitotal_find_product($item);

        $externalId = trim((string) ($item['productExternalId'] ?? $item['externalId'] ?? ''));
        $sku = trim((string) ($item['sku'] ?? $item['reference'] ?? '')) ?: $externalId;
        $name = trim((string) ($item['name'] ?? 'Producto Servitotal'));
        $price = servitotal_price_from_item($item);
        $available = array_key_exists('available', $item) ? (bool) $item['available'] : true;

        $attributes = [
            'type'             => 'goods',
            'name'             => $name,
            'reference'        => $sku,
            'barcode'          => $externalId ?: null,
            'price'            => $price,
            'cost'             => 0,
            'description'      => $item['description'] ?? null,
            'description_sale' => $item['description'] ?? null,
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

        if ($product) {
            if ($product->trashed()) {
                $product->restore();
            }

            $product->fill($attributes);
            $product->save();
        } else {
            $product = Product::create($attributes);
        }

        DB::table('products_products')
            ->where('id', $product->id)
            ->update(['invoice_policy' => 'order']);

        return $product;
    }
}

if (! function_exists('servitotal_stock_location')) {
    function servitotal_stock_location(int $companyId, ?string $branchId = null): ?Location
    {
        $warehouse = null;

        if ($branchId) {
            $warehouse = Warehouse::withoutGlobalScopes()
                ->where('company_id', $companyId)
                ->where(function ($query) use ($branchId) {
                    $query->where('code', $branchId)->orWhere('name', $branchId);
                })
                ->first();
        }

        $warehouse = $warehouse ?: Warehouse::withoutGlobalScopes()
            ->where('company_id', $companyId)
            ->orderBy('id')
            ->first();

        if (! $warehouse || ! $warehouse->lot_stock_location_id) {
            return null;
        }

        return Location::withoutGlobalScopes()->find($warehouse->lot_stock_location_id);
    }
}

if (! function_exists('servitotal_stock_available')) {
    function servitotal_stock_available(Product $product, Location $location): ?float
    {
        $rows = ProductQuantity::withoutGlobalScopes()
            ->where('product_id', $product->id)
            ->where('location_id', $location->id)
            ->get();

        if ($rows->isNotEmpty()) {
            return (float) $rows->sum('quantity') - (float) $rows->sum('reserved_quantity');
        }

        // Producto no rastreado en inventario: no debe bloquear el POS.
        return $product->is_storable ? 0.0 : null;
    }
}

if (! function_exists('servitotal_consume_product')) {
    function servitotal_consume_product(
        Product $product,
        Location $location,
        float $quantity,
        ?int $companyId = null,
        ?int $userId = null
    ): void {
        $quantity = abs($quantity);

        if ($quantity <= 0) {
            return;
        }

        $stock = ProductQuantity::withoutGlobalScopes()
            ->where('product_id', $product->id)
            ->where('location_id', $location->id)
            ->whereNull('lot_id')
            ->whereNull('package_id')
            ->lockForUpdate()
            ->first();

        if ($stock) {
            $stock->update([
                'quantity' => (float) $stock->quantity - $quantity,
            ]);

            return;
        }

        // Si el producto no es inventariable y no tiene stock previo, no se
        // crea una fila negativa (evita falsos "Agotado" en el POS).
        if (! $product->is_storable) {
            return;
        }

        ProductQuantity::withoutGlobalScopes()->create([
            'product_id'        => $product->id,
            'location_id'       => $location->id,
            'quantity'          => -$quantity,
            'reserved_quantity' => 0,
            'company_id'        => $companyId ?: $location->company_id,
            'creator_id'        => $userId,
            'incoming_at'       => now(),
        ]);
    }
}

if (! function_exists('servitotal_pay_invoice')) {
    /**
     * Registra el pago de una factura ya contabilizada y la concilia.
     * Devuelve null si no hay nada que pagar o si falla (se registra en el log).
     */
    function servitotal_pay_invoice(AccountMove $invoice, string $paymentMethod = 'efectivo'): ?PaymentRegister
    {
        try {
            $paymentState = $invoice->payment_state?->value ?? $invoice->payment_state;
            $moveState = $invoice->state?->value ?? $invoice->state;

            if ($moveState !== 'posted' || in_array($paymentState, ['paid', 'reversed'], true)) {
                return null;
            }

            $lineIds = $invoice->paymentTermLines
                ->filter(fn ($line) => ! $line->reconciled)
                ->pluck('id')
                ->toArray();

            if (empty($lineIds)) {
                return null;
            }

            $register = new PaymentRegister;
            $register->lines = $invoice->lines;
            $register->company = $invoice->company;
            $register->currency = $invoice->currency;
            $register->currency_id = $invoice->currency_id;
            $register->payment_date = now()->toDateString();
            $register->payment_type = PaymentType::RECEIVE;

            $register->computeBatches();
            $register->computeAvailableJournalIds();

            $isCash = in_array(strtolower($paymentMethod), ['efectivo', 'cash', 'liq'], true);
            $preferredType = $isCash ? 'cash' : 'bank';

            $journalId = DB::table('accounts_journals')
                ->where('company_id', $invoice->company_id)
                ->where('type', $preferredType)
                ->value('id');

            $availableJournalIds = $register->available_journal_ids ?? [];

            if (! $journalId || ! in_array((int) $journalId, array_map('intval', $availableJournalIds), true)) {
                $journalId = $availableJournalIds[0] ?? null;
            }

            if (! $journalId) {
                return null;
            }

            $journal = Journal::find($journalId);
            $register->journal_id = $journalId;
            $register->journal = $journal;
            $register->computePaymentMethodLineId();

            if (! $register->payment_method_line_id) {
                return null;
            }

            $amountsToPay = $register->getTotalAmountsToPay($register->batches);
            $amount = $amountsToPay['amount_by_default'] ?? $invoice->amount_residual;

            $paymentRegister = PaymentRegister::create([
                'currency_id'            => $register->currency_id,
                'journal_id'             => (int) $journalId,
                'partner_bank_id'        => null,
                'payment_method_line_id' => $register->payment_method_line_id,
                'communication'          => $invoice->name,
                'installments_mode'      => 'full',
                'payment_date'           => $register->payment_date,
                'amount'                 => $amount,
            ]);

            $paymentRegister->lines()->sync($lineIds);
            $paymentRegister->refresh();
            $paymentRegister->computeFromLines();
            $paymentRegister->save();

            AccountFacade::createPayments($paymentRegister);

            $invoice->refresh();

            Log::info('Servitotal: pago registrado en AureusERP', [
                'invoice_id'  => $invoice->id,
                'payment_id'  => $paymentRegister->id,
                'method'      => $paymentMethod,
                'amount'      => $amount,
                'payment_state' => $invoice->payment_state?->value ?? $invoice->payment_state,
            ]);

            return $paymentRegister;
        } catch (Throwable $e) {
            Log::error('Servitotal: no se pudo registrar el pago de la factura', [
                'invoice_id' => $invoice->id,
                'message'    => $e->getMessage(),
                'trace'      => $e->getTraceAsString(),
            ]);

            return null;
        }
    }
}

if (! function_exists('servitotal_ensure_invoice')) {
    /**
     * @return array{0: ?AccountMove, 1: ?string}
     */
    function servitotal_ensure_invoice(Order $order, string $paymentMethod = 'efectivo'): array
    {
        $invoice = $order->accountMoves()
            ->where('move_type', 'out_invoice')
            ->first();

        if ($invoice) {
            if ($invoice->state !== \Webkul\Account\Enums\MoveState::POSTED) {
                try {
                    $invoice = app(\Webkul\Account\AccountManager::class)->confirmMove($invoice);
                } catch (Throwable $e) {
                    Log::warning('Servitotal: factura existente en borrador, no se pudo contabilizar', [
                        'invoice_id' => $invoice->id,
                        'message'    => $e->getMessage(),
                    ]);
                }
            }

            $invoice->refresh();

            if ($invoice->state === \Webkul\Account\Enums\MoveState::POSTED) {
                servitotal_pay_invoice($invoice, $paymentMethod);
                $invoice->refresh();
            }

            return [$invoice, null];
        }

        try {
            $productIds = $order->lines()
                ->pluck('product_id')
                ->filter()
                ->unique()
                ->values()
                ->all();

            if (! empty($productIds)) {
                DB::table('products_products')
                    ->whereIn('id', $productIds)
                    ->update(['invoice_policy' => 'order']);
            }

            $order = SaleOrderFacade::computeSaleOrder($order->refresh());

            $invoice = app(\Webkul\Sale\Services\Invoicer::class)->createInvoice($order);

            try {
                $invoice = app(\Webkul\Account\AccountManager::class)->confirmMove($invoice);
            } catch (Throwable $e) {
                Log::warning('Servitotal: factura creada en borrador, no se pudo contabilizar', [
                    'invoice_id' => $invoice->id,
                    'message'    => $e->getMessage(),
                ]);
            }

            $invoice->refresh();

            if ($invoice->state === \Webkul\Account\Enums\MoveState::POSTED) {
                servitotal_pay_invoice($invoice, $paymentMethod);
                $invoice->refresh();
            }

            SaleOrderFacade::computeSaleOrder($order->refresh());

            return [$invoice, null];
        } catch (Throwable $e) {
            Log::error('Servitotal: no se pudo crear la factura en AureusERP', [
                'order_id' => $order->id,
                'message'  => $e->getMessage(),
                'trace'    => $e->getTraceAsString(),
            ]);

            return [null, $e->getMessage()];
        }
    }
}

if (! function_exists('servitotal_sale_response')) {
    function servitotal_sale_response(Order $order, AccountMove $invoice, bool $created)
    {
        return response()->json([
            'status'  => 'success',
            'message' => $created ? 'Sale created successfully.' : 'Sale already existed.',
            'data'    => [
                'orderId'       => $order->id,
                'order_id'      => $order->id,
                'orderNumber'   => $order->name,
                'order_number'  => $order->name,
                'invoiceId'     => $invoice->id,
                'invoice_id'    => $invoice->id,
                'invoiceNumber' => $invoice->name,
                'invoice_number' => $invoice->name,
                'amountUntaxed'  => (float) $order->amount_untaxed,
                'amountTax'      => (float) $order->amount_tax,
                'amountTotal'    => (float) $order->amount_total,
                'paymentState'   => $invoice->payment_state?->value ?? $invoice->payment_state,
                'payment_state'  => $invoice->payment_state?->value ?? $invoice->payment_state,
                'amountResidual' => (float) $invoice->amount_residual,
                'amount_residual'=> (float) $invoice->amount_residual,
            ],
        ], 200);
    }
}

/*
|--------------------------------------------------------------------------
| Rutas
|--------------------------------------------------------------------------
*/

Route::middleware([\App\Http\Middleware\VerifyApiKey::class])
    ->prefix('v1')
    ->group(function () {
        /*
        |------------------------------------------------------------------
        | Productos
        |------------------------------------------------------------------
        */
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
                $price = servitotal_price_from_item($data);
                $available = array_key_exists('available', $data) ? (bool) $data['available'] : true;

                $userId = servitotal_api_user_id();
                $companyId = servitotal_company_id($data['company_id'] ?? null);
                $categoryId = servitotal_category_id($data['category_id'] ?? null, $data['category'] ?? null, $userId);
                $uomId = servitotal_uom_id($data['uom_id'] ?? null);

                $product = DB::transaction(function () use ($data, $externalId, $sku, $price, $available, $companyId, $categoryId, $uomId, $userId) {
                    $product = servitotal_find_product([
                        'productExternalId' => $externalId,
                        'sku'               => $sku,
                    ]);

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

                    if ($product) {
                        if ($product->trashed()) {
                            $product->restore();
                        }

                        $product->fill($attributes);
                        $product->save();
                        $created = false;
                    } else {
                        $product = Product::create($attributes);
                        $created = true;
                    }

                    DB::table('products_products')
                        ->where('id', $product->id)
                        ->update(['invoice_policy' => 'order']);

                    return [$product, $created];
                });

                [$product, $created] = $product;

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
                    'message' => $created ? 'Product created successfully.' : 'Product updated successfully.',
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

        /*
        |------------------------------------------------------------------
        | Empleados
        |------------------------------------------------------------------
        */
        Route::post('/employees', function (Request $request) {
            try {
                $data = $request->validate([
                    'externalId' => ['required', 'string', 'max:255'],
                    'name'       => ['required', 'string', 'max:255'],
                    'email'      => ['nullable', 'email', 'max:255'],
                    'phone'      => ['nullable', 'string', 'max:50'],
                    'position'   => ['nullable', 'string', 'max:50'],
                    'branchId'   => ['nullable', 'string', 'max:100'],
                    'status'     => ['nullable', 'in:active,inactive'],
                    'company_id' => ['nullable', 'integer', 'exists:companies,id'],
                ]);

                $userId = servitotal_api_user_id();
                $companyId = servitotal_company_id($data['company_id'] ?? null);
                $externalId = trim($data['externalId']);

                $positions = [
                    'waiter'  => 'Mesero',
                    'cook'    => 'Cocinero',
                    'cashier' => 'Cajero',
                    'admin'   => 'Administrador',
                    'other'   => 'Otro',
                ];

                $position = $data['position'] ?? 'waiter';
                $jobTitle = $positions[$position] ?? $position;
                $isActive = ($data['status'] ?? 'active') === 'active';

                $employee = Employee::withoutGlobalScopes()
                    ->withTrashed()
                    ->where('barcode', $externalId)
                    ->orderBy('id')
                    ->first();

                $attributes = [
                    'company_id'    => $companyId,
                    'name'          => trim($data['name']),
                    'work_email'    => $data['email'] ?? null,
                    'work_phone'    => $data['phone'] ?? null,
                    'mobile_phone'  => $data['phone'] ?? null,
                    'job_title'     => $jobTitle,
                    'employee_type' => 'employee',
                    'barcode'       => $externalId,
                    'is_active'     => $isActive,
                    'creator_id'    => $userId,
                ];

                if ($employee) {
                    if ($employee->trashed()) {
                        $employee->restore();
                    }

                    $employee->fill($attributes);
                    $employee->save();
                    $created = false;
                } else {
                    $employee = Employee::create($attributes);
                    $created = true;
                }

                Log::info('AureusERP employee synced from Servitotal', [
                    'employee_id' => $employee->id,
                    'external_id' => $externalId,
                    'created'     => $created,
                ]);

                return response()->json([
                    'status'  => 'success',
                    'message' => $created ? 'Employee created successfully.' : 'Employee updated successfully.',
                    'data'    => [
                        'employeeId'  => $employee->id,
                        'employee_id' => $employee->id,
                        'externalId'  => $externalId,
                        'name'        => $employee->name,
                        'email'       => $employee->work_email,
                        'position'    => $position,
                        'branchId'    => $data['branchId'] ?? 'main',
                        'active'      => (bool) $employee->is_active,
                        'created'     => $created,
                    ],
                ], 200);
            } catch (ValidationException $e) {
                return response()->json([
                    'status'  => 'error',
                    'message' => 'Validation failed.',
                    'errors'  => $e->errors(),
                ], 422);
            } catch (Throwable $e) {
                Log::error('AureusERP employee sync failed', [
                    'message' => $e->getMessage(),
                    'payload' => $request->all(),
                    'trace'   => $e->getTraceAsString(),
                ]);

                return response()->json([
                    'status'  => 'error',
                    'message' => 'No se pudo sincronizar el empleado.',
                    'error'   => config('app.debug') ? $e->getMessage() : null,
                ], 500);
            }
        });

        Route::post('/employees/{externalId}/attendance', function (Request $request, string $externalId) {
            try {
                $data = $request->validate([
                    'type'       => ['required', 'in:in,out'],
                    'occurredAt' => ['nullable', 'string'],
                    'branchId'   => ['nullable', 'string'],
                    'shiftExternalId' => ['nullable', 'string'],
                ]);

                $employee = Employee::withoutGlobalScopes()
                    ->where('barcode', $externalId)
                    ->first();

                $shiftExternalId = $data['shiftExternalId']
                    ?? $request->input('shiftExternalId')
                    ?? ($externalId.'_'.now()->toDateString());

                DB::table('servitotal_attendance_logs')->updateOrInsert(
                    [
                        'shift_external_id' => $shiftExternalId,
                        'type'              => $data['type'],
                    ],
                    [
                        'employee_external_id' => $externalId,
                        'employee_id'          => $employee?->id,
                        'occurred_at'          => $data['occurredAt'] ?? now()->toIso8601String(),
                        'payload'              => json_encode($request->all()),
                        'updated_at'           => now(),
                        'created_at'           => now(),
                    ]
                );

                return response()->json([
                    'status'  => 'success',
                    'message' => 'Attendance recorded.',
                    'data'    => [
                        'employeeExternalId' => $externalId,
                        'employeeId'         => $employee?->id,
                        'shiftExternalId'    => $shiftExternalId,
                        'type'               => $data['type'],
                    ],
                ], 200);
            } catch (ValidationException $e) {
                return response()->json([
                    'status'  => 'error',
                    'message' => 'Validation failed.',
                    'errors'  => $e->errors(),
                ], 422);
            } catch (Throwable $e) {
                Log::error('Servitotal attendance sync failed', [
                    'external_id' => $externalId,
                    'message'     => $e->getMessage(),
                    'payload'     => $request->all(),
                ]);

                return response()->json([
                    'status'  => 'error',
                    'message' => 'No se pudo registrar la asistencia.',
                ], 500);
            }
        });

        Route::post('/employees/{externalId}/shifts', function (Request $request, string $externalId) {
            try {
                $data = $request->validate([
                    'shiftExternalId' => ['nullable', 'string'],
                    'startedAt'       => ['nullable', 'string'],
                    'endedAt'         => ['nullable', 'string'],
                    'hours'           => ['nullable', 'numeric'],
                    'status'          => ['nullable', 'in:open,closed'],
                    'branchId'        => ['nullable', 'string'],
                ]);

                $employee = Employee::withoutGlobalScopes()
                    ->where('barcode', $externalId)
                    ->first();

                $shiftExternalId = $data['shiftExternalId']
                    ?? $request->input('shiftExternalId')
                    ?? ($externalId.'_'.now()->toDateString());

                DB::table('servitotal_shifts')->updateOrInsert(
                    ['external_id' => $shiftExternalId],
                    [
                        'employee_external_id' => $externalId,
                        'employee_id'          => $employee?->id,
                        'branch_id'            => $data['branchId'] ?? 'main',
                        'started_at'           => $data['startedAt'] ?? null,
                        'ended_at'             => $data['endedAt'] ?? null,
                        'hours'                => $data['hours'] ?? null,
                        'status'               => $data['status'] ?? 'open',
                        'payload'              => json_encode($request->all()),
                        'updated_at'           => now(),
                        'created_at'           => now(),
                    ]
                );

                return response()->json([
                    'status'  => 'success',
                    'message' => 'Shift recorded.',
                    'data'    => [
                        'employeeExternalId' => $externalId,
                        'employeeId'         => $employee?->id,
                        'shiftExternalId'    => $shiftExternalId,
                    ],
                ], 200);
            } catch (ValidationException $e) {
                return response()->json([
                    'status'  => 'error',
                    'message' => 'Validation failed.',
                    'errors'  => $e->errors(),
                ], 422);
            } catch (Throwable $e) {
                Log::error('Servitotal shift sync failed', [
                    'external_id' => $externalId,
                    'message'     => $e->getMessage(),
                    'payload'     => $request->all(),
                ]);

                return response()->json([
                    'status'  => 'error',
                    'message' => 'No se pudo registrar el turno.',
                ], 500);
            }
        });

        /*
        |------------------------------------------------------------------
        | Ventas + facturas
        |------------------------------------------------------------------
        */
        Route::post('/sales', function (Request $request) {
            try {
                $payload = $request->all();
                $externalId = trim((string) ($payload['externalId'] ?? $payload['orderId'] ?? ''));
                $items = $payload['items'] ?? $payload['lines'] ?? [];

                if ($externalId === '') {
                    throw ValidationException::withMessages([
                        'externalId' => 'El identificador externo de la venta es obligatorio.',
                    ]);
                }

                if (! is_array($items) || count($items) === 0) {
                    throw ValidationException::withMessages([
                        'items' => 'La venta debe incluir al menos una línea.',
                    ]);
                }

                foreach ($items as $index => $item) {
                    if (! is_array($item) || servitotal_quantity_from_item($item) <= 0) {
                        throw ValidationException::withMessages([
                            "items.$index.quantity" => 'La cantidad debe ser mayor a 0.',
                        ]);
                    }
                }

                $userId = servitotal_api_user_id();
                $companyId = servitotal_company_id();
                $restaurantName = trim((string) ($payload['restaurant']['name'] ?? 'Servitotal POS'));
                $partnerId = servitotal_partner_id($companyId, $userId, $restaurantName ?: 'Servitotal POS');
                $paymentTermId = servitotal_payment_term_id($companyId, $userId);
                $categoryId = servitotal_category_id(null, $payload['category'] ?? null, $userId);
                $uomId = servitotal_uom_id();
                $taxId = servitotal_sale_tax_id();
                $paymentMethod = $payload['payment']['method'] ?? $payload['paymentMethod'] ?? 'efectivo';

                $existing = Order::withoutGlobalScopes()
                    ->where('client_order_ref', $externalId)
                    ->orWhere('origin', 'SERVITOTAL-'.$externalId)
                    ->orderBy('id')
                    ->first();

                if ($existing) {
                    [$invoice, $invoiceError] = servitotal_ensure_invoice($existing, $paymentMethod);

                    if (! $invoice) {
                        return response()->json([
                            'status'  => 'success',
                            'message' => 'La venta ya existía; la factura quedó pendiente de configuración contable.',
                            'warning' => $invoiceError,
                            'data'    => [
                                'orderId'       => $existing->id,
                                'order_id'      => $existing->id,
                                'orderNumber'   => $existing->name,
                                'order_number'  => $existing->name,
                                'invoiceId'     => null,
                                'invoice_id'    => null,
                                'invoicePending'=> true,
                            ],
                        ], 200);
                    }

                    return servitotal_sale_response($existing, $invoice, false);
                }

                $closedAt = $payload['closedAt'] ?? $payload['closed_at'] ?? now()->toIso8601String();

                try {
                    $dateOrder = Carbon::parse($closedAt)->toDateString();
                } catch (Throwable) {
                    $dateOrder = now()->toDateString();
                }

                $waiterName = $payload['waiter']['name'] ?? $payload['waiterNombre'] ?? 'Sin asignar';
                $note = 'Servitotal POS · Pago: '.$paymentMethod.' · Mesero: '.$waiterName.' · Ref: '.$externalId;

                $order = DB::transaction(function () use (
                    $payload,
                    $items,
                    $externalId,
                    $companyId,
                    $partnerId,
                    $paymentTermId,
                    $categoryId,
                    $uomId,
                    $taxId,
                    $userId,
                    $dateOrder,
                    $note
                ) {
                    $order = Order::create([
                        'company_id'      => $companyId,
                        'partner_id'      => $partnerId,
                        'payment_term_id' => $paymentTermId,
                        'date_order'      => $dateOrder,
                        'state'           => 'draft',
                        'invoice_status'  => 'no',
                        'origin'          => 'SERVITOTAL-'.$externalId,
                        'client_order_ref'=> $externalId,
                        'note'            => $note,
                        'user_id'         => $userId,
                    ]);

                    foreach ($items as $item) {
                        $quantity = servitotal_quantity_from_item($item);

                        if ($quantity <= 0) {
                            continue;
                        }

                        $product = servitotal_resolve_product(
                            $item,
                            $companyId,
                            $categoryId,
                            $uomId,
                            $userId
                        );

                        $line = $order->lines()->create([
                            'name'             => $product->name,
                            'product_id'       => $product->id,
                            'product_uom_id'   => $product->uom_id ?: $uomId,
                            'product_uom_qty'  => $quantity,
                            'product_qty'      => $quantity,
                            'price_unit'       => servitotal_price_from_item($item),
                            'discount'         => 0,
                            'customer_lead'    => 0,
                            'state'            => 'draft',
                            'company_id'       => $companyId,
                            'currency_id'      => $order->currency_id,
                            'order_partner_id' => $partnerId,
                            'salesman_id'      => $userId,
                        ]);

                        if ($taxId) {
                            $line->taxes()->sync([$taxId]);
                        }
                    }

                    $tipCents = (int) ($payload['tipCents'] ?? 0);

                    if ($tipCents > 0) {
                        $tipProduct = servitotal_resolve_product([
                            'productExternalId' => 'servitotal:tip',
                            'sku'               => 'SERVITOTAL-TIP',
                            'name'              => 'Propina',
                            'priceCents'        => 0,
                            'available'         => true,
                        ], $companyId, $categoryId, $uomId, $userId);

                        $order->lines()->create([
                            'name'             => 'Propina',
                            'product_id'       => $tipProduct->id,
                            'product_uom_id'   => $tipProduct->uom_id ?: $uomId,
                            'product_uom_qty'  => 1,
                            'product_qty'      => 1,
                            'price_unit'       => round($tipCents / 100, 4),
                            'discount'         => 0,
                            'customer_lead'    => 0,
                            'state'            => 'draft',
                            'company_id'       => $companyId,
                            'currency_id'      => $order->currency_id,
                            'order_partner_id' => $partnerId,
                            'salesman_id'      => $userId,
                        ]);
                    }

                    $order->update([
                        'state'          => 'sale',
                        'invoice_status' => 'to_invoice',
                    ]);

                    $order = SaleOrderFacade::computeSaleOrder($order->refresh());

                    $inventoryLines = $payload['inventoryLines'] ?? $payload['inventory_lines'] ?? [];

                    if (is_array($inventoryLines) && count($inventoryLines) > 0) {
                        $location = servitotal_stock_location(
                            $companyId,
                            $payload['branchId'] ?? $payload['branch_id'] ?? null
                        );

                        if ($location) {
                            foreach ($inventoryLines as $line) {
                                $quantity = (float) ($line['quantity'] ?? 0);

                                if ($quantity <= 0) {
                                    continue;
                                }

                                $product = servitotal_find_product($line);

                                if (! $product) {
                                    Log::warning('Servitotal inventory line product not found', [
                                        'line' => $line,
                                    ]);

                                    continue;
                                }

                                servitotal_consume_product(
                                    $product,
                                    $location,
                                    $quantity,
                                    $companyId,
                                    $userId
                                );
                            }
                        } else {
                            Log::warning('Servitotal inventory consume skipped: no stock location', [
                                'company_id' => $companyId,
                            ]);
                        }
                    }

                    return $order;
                });

                [$invoice, $invoiceError] = servitotal_ensure_invoice($order, $paymentMethod);

                if (! $invoice) {
                    return response()->json([
                        'status'  => 'success',
                        'message' => 'La venta se creó; la factura quedó pendiente de configuración contable.',
                        'warning' => $invoiceError,
                        'data'    => [
                            'orderId'       => $order->id,
                            'order_id'      => $order->id,
                            'orderNumber'   => $order->name,
                            'order_number'  => $order->name,
                            'invoiceId'     => null,
                            'invoice_id'    => null,
                            'invoicePending'=> true,
                        ],
                    ], 200);
                }

                Log::info('AureusERP sale synced from Servitotal', [
                    'order_id'    => $order->id,
                    'invoice_id'  => $invoice->id,
                    'external_id' => $externalId,
                ]);

                return servitotal_sale_response($order, $invoice, true);
            } catch (ValidationException $e) {
                return response()->json([
                    'status'  => 'error',
                    'message' => 'Validation failed.',
                    'errors'  => $e->errors(),
                ], 422);
            } catch (Throwable $e) {
                Log::error('AureusERP sale sync failed', [
                    'message' => $e->getMessage(),
                    'payload' => $request->all(),
                    'file'    => $e->getFile(),
                    'line'    => $e->getLine(),
                    'trace'   => $e->getTraceAsString(),
                ]);

                return response()->json([
                    'status'  => 'error',
                    'message' => 'No se pudo sincronizar la venta en AureusERP.',
                    'error'   => config('app.debug') ? $e->getMessage() : null,
                ], 500);
            }
        });

        /*
        |------------------------------------------------------------------
        | Inventario
        |------------------------------------------------------------------
        */
        Route::get('/inventory/stock', function (Request $request) {
            try {
                $companyId = servitotal_company_id();
                $branchId = $request->query('branch_id');
                $externalIds = array_values(array_filter(array_map(
                    'trim',
                    explode(',', (string) $request->query('external_ids', ''))
                )));

                $location = servitotal_stock_location($companyId, $branchId);

                if (! $location) {
                    return response()->json([
                        'ok'    => false,
                        'error' => 'No hay ubicación de stock configurada para la compañía.',
                    ], 503);
                }

                $stock = [];

                foreach (array_slice($externalIds, 0, 100) as $externalId) {
                    $product = servitotal_find_product([
                        'productExternalId' => $externalId,
                    ]);

                    if (! $product) {
                        continue;
                    }

                    $available = servitotal_stock_available($product, $location);

                    if ($available === null) {
                        continue;
                    }

                    $stock[] = [
                        'externalId' => $externalId,
                        'available'  => $available,
                        'unit'       => $product->uom?->name,
                    ];
                }

                return response()->json([
                    'ok'    => true,
                    'stock' => $stock,
                ], 200);
            } catch (Throwable $e) {
                Log::error('Servitotal inventory stock failed', [
                    'message' => $e->getMessage(),
                    'query'   => $request->query(),
                ]);

                return response()->json([
                    'ok'    => false,
                    'error' => 'No se pudo consultar el inventario.',
                ], 500);
            }
        });

        Route::post('/inventory/consume', function (Request $request) {
            try {
                $data = $request->validate([
                    'externalId' => ['required', 'string', 'max:255'],
                    'branchId'   => ['nullable', 'string'],
                    'reason'     => ['nullable', 'string'],
                    'occurredAt' => ['nullable', 'string'],
                    'lines'      => ['required', 'array', 'min:1'],
                ]);

                $externalId = trim($data['externalId']);

                $already = DB::table('servitotal_inventory_consumptions')
                    ->where('external_id', $externalId)
                    ->exists();

                if ($already) {
                    return response()->json([
                        'status'    => 'success',
                        'message'   => 'Consumption already processed.',
                        'duplicate' => true,
                        'data'      => ['externalId' => $externalId],
                    ], 200);
                }

                $userId = servitotal_api_user_id();
                $companyId = servitotal_company_id();
                $location = servitotal_stock_location($companyId, $data['branchId'] ?? null);

                if (! $location) {
                    return response()->json([
                        'status'  => 'error',
                        'message' => 'No hay ubicación de stock configurada.',
                    ], 503);
                }

                DB::transaction(function () use ($data, $externalId, $companyId, $userId, $location) {
                    foreach ($data['lines'] as $line) {
                        $quantity = (float) ($line['quantity'] ?? 0);

                        if ($quantity <= 0) {
                            continue;
                        }

                        $product = servitotal_find_product($line);

                        if (! $product) {
                            Log::warning('Servitotal inventory consume product not found', [
                                'line' => $line,
                            ]);

                            continue;
                        }

                        servitotal_consume_product(
                            $product,
                            $location,
                            $quantity,
                            $companyId,
                            $userId
                        );
                    }

                    DB::table('servitotal_inventory_consumptions')->insert([
                        'external_id' => $externalId,
                        'branch_id'   => $data['branchId'] ?? 'main',
                        'reason'      => $data['reason'] ?? 'servitotal',
                        'lines'       => json_encode($data['lines']),
                        'occurred_at' => $data['occurredAt'] ?? now()->toIso8601String(),
                        'created_at'  => now(),
                        'updated_at'  => now(),
                    ]);
                });

                return response()->json([
                    'status'  => 'success',
                    'message' => 'Consumption processed.',
                    'data'    => ['externalId' => $externalId],
                ], 200);
            } catch (ValidationException $e) {
                return response()->json([
                    'status'  => 'error',
                    'message' => 'Validation failed.',
                    'errors'  => $e->errors(),
                ], 422);
            } catch (Throwable $e) {
                Log::error('Servitotal inventory consume failed', [
                    'message' => $e->getMessage(),
                    'payload' => $request->all(),
                    'trace'   => $e->getTraceAsString(),
                ]);

                return response()->json([
                    'status'  => 'error',
                    'message' => 'No se pudo consumir el inventario.',
                    'error'   => config('app.debug') ? $e->getMessage() : null,
                ], 500);
            }
        });

        /*
        |------------------------------------------------------------------
        | Health
        |------------------------------------------------------------------
        */
        Route::get('/health', function () {
            $result = [
                'status'        => 'success',
                'erp'           => 'aureuserp',
                'time'          => now()->toIso8601String(),
                'database'      => false,
                'tables'        => [],
                'seeders'       => [],
                'counts'        => [],
                'recent_sales'  => [],
                'warnings'      => [],
            ];

            try {
                DB::select('select 1');

                $result['database'] = true;

                $tables = [
                    'products_products',
                    'products_categories',
                    'unit_of_measures',
                    'companies',
                    'partners_partners',
                    'employees_employees',
                    'sales_orders',
                    'sales_order_lines',
                    'accounts_account_moves',
                    'accounts_journals',
                    'accounts_taxes',
                    'inventories_product_quantities',
                    'inventories_locations',
                    'inventories_warehouses',
                    'servitotal_shifts',
                    'servitotal_attendance_logs',
                    'servitotal_inventory_consumptions',
                ];

                foreach ($tables as $table) {
                    $result['tables'][$table] = Schema::hasTable($table);
                }

                $result['seeders'] = [
                    'companies'      => Schema::hasTable('companies') ? DB::table('companies')->count() : 0,
                    'categories'     => Schema::hasTable('products_categories') ? DB::table('products_categories')->count() : 0,
                    'uoms'           => Schema::hasTable('unit_of_measures') ? DB::table('unit_of_measures')->count() : 0,
                    'payment_terms'  => Schema::hasTable('accounts_payment_terms') ? DB::table('accounts_payment_terms')->count() : 0,
                    'sale_journals'  => Schema::hasTable('accounts_journals') ? DB::table('accounts_journals')->where('type', 'sale')->count() : 0,
                    'sale_taxes'     => Schema::hasTable('accounts_taxes') ? DB::table('accounts_taxes')->where('type_tax_use', 'sale')->count() : 0,
                ];

                if (Schema::hasTable('products_products')) {
                    $result['counts']['products'] = DB::table('products_products')->count();
                }

                if (Schema::hasTable('employees_employees')) {
                    $result['counts']['employees'] = DB::table('employees_employees')->count();
                }

                if (Schema::hasTable('sales_orders')) {
                    $result['counts']['sales_orders'] = DB::table('sales_orders')->count();
                    $result['recent_sales'] = DB::table('sales_orders')
                        ->orderByDesc('id')
                        ->limit(5)
                        ->get(['id', 'name', 'state', 'invoice_status', 'amount_total', 'created_at'])
                        ->toArray();
                }

                if (Schema::hasTable('accounts_account_moves')) {
                    $result['counts']['invoices'] = DB::table('accounts_account_moves')
                        ->where('move_type', 'out_invoice')
                        ->count();
                }

                if (Schema::hasTable('servitotal_shifts')) {
                    $result['counts']['servitotal_shifts'] = DB::table('servitotal_shifts')->count();
                }

                if (Schema::hasTable('servitotal_attendance_logs')) {
                    $result['counts']['servitotal_attendance_logs'] = DB::table('servitotal_attendance_logs')->count();
                }

                foreach ($result['tables'] as $table => $exists) {
                    if (! $exists) {
                        $result['warnings'][] = "Falta la tabla {$table}";
                    }
                }

                foreach (['companies', 'categories', 'uoms', 'payment_terms', 'sale_journals', 'sale_taxes'] as $key) {
                    if (empty($result['seeders'][$key])) {
                        $result['warnings'][] = "Falta configuración base: {$key}";
                    }
                }
            } catch (Throwable $e) {
                $result['status'] = 'error';
                $result['error']  = $e->getMessage();
            }

            return response()->json($result, $result['status'] === 'success' ? 200 : 500);
        });
    });
