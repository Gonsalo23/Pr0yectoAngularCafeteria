import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { CafeteriaApiService, CreateCoupon } from '../../cafeteria-api.service';
import { ApiDailySales, ApiProductRanking } from '../../models/coffeestation.models';

function localDateValue(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function apiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    const body = error.error;
    const detail = typeof body === 'string'
      ? body
      : body && typeof body === 'object'
        ? body.detail ?? body.message ?? body.error
        : '';
    return `HTTP ${error.status}${detail ? `: ${detail}` : ''}`;
  }
  return error instanceof Error ? error.message : fallback;
}

const COUPON_PREFIXES = ['CAFE', 'AROMA', 'BARISTA', 'PROMO', 'LATTE'] as const;

@Component({
  selector: 'app-reports',
  imports: [FormsModule, MatButtonModule, MatCardModule, MatFormFieldModule, MatInputModule],
  templateUrl: './reports.component.html',
  styleUrl: './reports.component.css',
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class ReportsComponent implements OnInit {
  private readonly api = inject(CafeteriaApiService);
  private readonly router = inject(Router);
  readonly sales = signal<ApiDailySales | null>(null);
  readonly ranking = signal<ApiProductRanking[]>([]);
  readonly showCoupon = signal(false);
  readonly savingCoupon = signal(false);
  readonly error = signal('');
  readonly salesError = signal('');
  readonly rankingError = signal('');
  readonly success = signal('');
  readonly loading = signal(false);
  readonly reportDate = signal(localDateValue());
  readonly rankingStart = signal(localDateValue());
  readonly rankingEnd = signal(localDateValue());
  readonly coupon = signal({ code: '', type: 'porcentaje' as 'porcentaje' | 'fijo', value: '', maxUses: '', minimum: '0', start: localDateValue(), end: localDateValue(), email: '' });

  ngOnInit() { void this.load(); }

  get couponDiscountPreview(): string {
    const current = this.coupon();
    const numeric = Number(String(current.value).replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return current.type === 'porcentaje' ? '— %' : '— €';
    }
    if (current.type === 'porcentaje') {
      const formatted = Number.isInteger(numeric) ? String(numeric) : numeric.toFixed(2).replace('.', ',');
      return `${formatted} %`;
    }
    return `${numeric.toFixed(2).replace('.', ',')} €`;
  }

  get couponMinimumPreview(): string {
    const numeric = Number(String(this.coupon().minimum).replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return 'Sin mínimo';
    }
    return `Mín. ${numeric.toFixed(2).replace('.', ',')} €`;
  }

  get couponUsesPreview(): string {
    const maxUses = Number(this.coupon().maxUses);
    if (!Number.isInteger(maxUses) || maxUses <= 0) {
      return 'Usos por definir';
    }
    return maxUses === 1 ? '1 uso máx.' : `${maxUses} usos máx.`;
  }

  formatPreviewDate(isoDate: string): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      return '—';
    }
    const [year, month, day] = isoDate.split('-');
    return `${day}/${month}/${year}`;
  }

  suggestCouponCode() {
    const prefix = COUPON_PREFIXES[Math.floor(Math.random() * COUPON_PREFIXES.length)];
    const suffix = Math.floor(100 + Math.random() * 900);
    this.coupon.update((v) => ({ ...v, code: `${prefix}${suffix}` }));
  }

  setCouponType(type: 'porcentaje' | 'fijo') {
    this.coupon.update((v) => ({ ...v, type }));
  }

  onEscape() {
    if (this.showCoupon() && !this.savingCoupon()) {
      this.closeCoupon();
    }
  }

  async load() {
    this.error.set('');
    this.salesError.set('');
    this.rankingError.set('');
    this.success.set('');
    if (!this.reportDate() || !this.rankingStart() || !this.rankingEnd()) {
      this.error.set('Selecciona la fecha de ventas y el periodo del ranking.');
      return;
    }
    if (this.rankingStart() > this.rankingEnd()) {
      this.error.set('La fecha inicial del ranking no puede ser posterior a la fecha final.');
      return;
    }
    this.loading.set(true);
    const [salesResult, rankingResult] = await Promise.allSettled([
      this.api.dailySales(this.reportDate()),
      this.api.productRanking(this.rankingStart(), this.rankingEnd()),
    ]);
    if (salesResult.status === 'fulfilled') {
      this.sales.set(salesResult.value);
    } else {
      this.salesError.set(apiErrorMessage(salesResult.reason, 'No se pudieron cargar las ventas del día.'));
    }
    if (rankingResult.status === 'fulfilled') {
      this.ranking.set(rankingResult.value);
    } else {
      this.rankingError.set(apiErrorMessage(rankingResult.reason, 'No se pudo cargar el ranking de productos.'));
    }
    this.loading.set(false);
  }

  async createCoupon() {
    if (this.savingCoupon()) {
      return;
    }
    this.error.set('');
    this.success.set('');
    const value = Number(String(this.coupon().value).replace(',', '.'));
    const maxUses = Number(this.coupon().maxUses);
    const minimum = Number(String(this.coupon().minimum).replace(',', '.'));
    const coupon = this.coupon();
    if (!coupon.code.trim() || !Number.isFinite(value) || value <= 0 || !Number.isInteger(maxUses) || maxUses <= 0) {
      this.error.set('Completa un código, un valor positivo y un número entero de usos máximos.');
      return;
    }
    if (coupon.type === 'porcentaje' && value > 100) {
      this.error.set('El descuento porcentual no puede superar el 100 %.');
      return;
    }
    if (!Number.isFinite(minimum) || minimum < 0 || !coupon.start || !coupon.end || coupon.start > coupon.end) {
      this.error.set('Revisa el importe mínimo y las fechas de vigencia.');
      return;
    }
    if (coupon.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(coupon.email.trim())) {
      this.error.set('Introduce un email válido para el cupón personal.');
      return;
    }
    const payload: CreateCoupon = {
      codigo: coupon.code.trim().toUpperCase(), tipo: coupon.type, valor: value,
      fechaInicio: `${coupon.start}T00:00:00`, fechaFin: `${coupon.end}T23:59:59`,
      maxUsos: maxUses, importeMinimo: Number.isFinite(minimum) ? minimum : 0,
      ...(coupon.email.trim() ? { emailCliente: coupon.email.trim() } : {}),
    };
    this.savingCoupon.set(true);
    try {
      await this.api.createCoupon(payload);
      this.showCoupon.set(false);
      this.coupon.set({ code: '', type: 'porcentaje', value: '', maxUses: '', minimum: '0', start: localDateValue(), end: localDateValue(), email: '' });
      this.success.set(`Cupón ${payload.codigo} creado correctamente.`);
    }
    catch (error) { this.error.set(apiErrorMessage(error, 'No se pudo crear el cupón.')); }
    finally { this.savingCoupon.set(false); }
  }

  openCoupon() {
    this.error.set('');
    this.success.set('');
    this.showCoupon.set(true);
  }

  closeCoupon() {
    this.error.set('');
    this.showCoupon.set(false);
  }

  home() { void this.router.navigateByUrl('/administracion'); }
}
