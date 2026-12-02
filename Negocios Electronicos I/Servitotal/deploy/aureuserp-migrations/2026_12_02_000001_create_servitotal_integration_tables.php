<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('servitotal_shifts')) {
            Schema::create('servitotal_shifts', function (Blueprint $table) {
                $table->id();
                $table->string('external_id')->unique();
                $table->string('employee_external_id')->index();
                $table->unsignedBigInteger('employee_id')->nullable()->index();
                $table->string('branch_id')->nullable();
                $table->string('started_at')->nullable();
                $table->string('ended_at')->nullable();
                $table->decimal('hours', 10, 2)->nullable();
                $table->string('status')->default('open');
                $table->json('payload')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('servitotal_attendance_logs')) {
            Schema::create('servitotal_attendance_logs', function (Blueprint $table) {
                $table->id();
                $table->string('shift_external_id')->index();
                $table->string('employee_external_id')->index();
                $table->unsignedBigInteger('employee_id')->nullable()->index();
                $table->string('type');
                $table->string('occurred_at');
                $table->json('payload')->nullable();
                $table->timestamps();

                $table->unique(['shift_external_id', 'type']);
            });
        }

        if (! Schema::hasTable('servitotal_inventory_consumptions')) {
            Schema::create('servitotal_inventory_consumptions', function (Blueprint $table) {
                $table->id();
                $table->string('external_id')->unique();
                $table->string('branch_id')->nullable();
                $table->string('reason')->nullable();
                $table->json('lines')->nullable();
                $table->string('occurred_at')->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('servitotal_attendance_logs');
        Schema::dropIfExists('servitotal_shifts');
        Schema::dropIfExists('servitotal_inventory_consumptions');
    }
};
