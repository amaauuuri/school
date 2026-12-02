<?php

/**
 * Marca como pagadas las facturas de ventas creadas por Servitotal.
 * Ejecutar en el servidor:
 *   sudo -u www-data php /tmp/aureuserp-pay-invoices.php
 *
 * Opcional:
 *   sudo -u www-data php /tmp/aureuserp-pay-invoices.php --invoice=10
 */

use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Webkul\Account\Enums\PaymentType;
use Webkul\Account\Facades\Account as AccountFacade;
use Webkul\Account\Models\Journal;
use Webkul\Account\Models\Move as AccountMove;
use Webkul\Account\Models\PaymentRegister;

require '/var/www/aureuserp/vendor/autoload.php';

$app = require '/var/www/aureuserp/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$userId = DB::table('users')->orderBy('id')->value('id');
if ($userId) {
    Auth::onceUsingId((int) $userId);
}

function pay_invoice(AccountMove $invoice, string $paymentMethod = 'efectivo'): ?PaymentRegister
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
            throw new RuntimeException('No hay journal disponible para el pago.');
        }

        $journal = Journal::find($journalId);
        $register->journal_id = $journalId;
        $register->journal = $journal;
        $register->computePaymentMethodLineId();

        if (! $register->payment_method_line_id) {
            throw new RuntimeException('No hay payment method line disponible.');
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

        echo "OK invoice={$invoice->id} name={$invoice->name} payment_state=".($invoice->payment_state?->value ?? $invoice->payment_state)." residual={$invoice->amount_residual}\n";

        return $paymentRegister;
    } catch (Throwable $e) {
        Log::error('Servitotal pay script failed', [
            'invoice_id' => $invoice->id,
            'message'    => $e->getMessage(),
            'trace'      => $e->getTraceAsString(),
        ]);

        echo "ERROR invoice={$invoice->id} name={$invoice->name}: {$e->getMessage()}\n";

        return null;
    }
}

$invoiceArg = null;
foreach ($argv as $arg) {
    if (str_starts_with($arg, '--invoice=')) {
        $invoiceArg = (int) substr($arg, strlen('--invoice='));
    }
}

if ($invoiceArg) {
    $invoices = AccountMove::where('id', $invoiceArg)
        ->where('move_type', 'out_invoice')
        ->get();
} else {
    $invoiceIds = DB::table('sales_order_invoices')
        ->join('sales_orders', 'sales_orders.id', '=', 'sales_order_invoices.order_id')
        ->where('sales_orders.origin', 'like', 'SERVITOTAL-%')
        ->pluck('sales_order_invoices.move_id')
        ->unique()
        ->all();

    $invoices = AccountMove::whereIn('id', $invoiceIds)
        ->where('move_type', 'out_invoice')
        ->where('state', 'posted')
        ->whereIn('payment_state', ['not_paid', 'partial', 'in_payment'])
        ->orderBy('id')
        ->get();
}

echo 'Facturas a procesar: '.$invoices->count()."\n";

foreach ($invoices as $invoice) {
    $order = DB::table('sales_order_invoices')
        ->join('sales_orders', 'sales_orders.id', '=', 'sales_order_invoices.order_id')
        ->where('sales_order_invoices.move_id', $invoice->id)
        ->first(['sales_orders.note']);

    $method = str_contains((string) ($order->note ?? ''), 'Pago: efectivo') ? 'efectivo' : 'tarjeta';

    pay_invoice($invoice, $method);
}
