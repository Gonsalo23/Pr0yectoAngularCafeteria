import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { CafeteriaApiService, CreateCoupon } from '../../cafeteria-api.service';
import { ApiDailySales, ApiProductRanking } from '../../models/coffeestation.models';

@Component({
  selector: 'app-reports',
  imports: [FormsModule, MatButtonModule, MatCardModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  templateUrl: './reports.component.html',
  styleUrl: './reports.component.css',
})
export class ReportsComponent implements OnInit {
  private readonly api = inject(CafeteriaApiService);
  private readonly router = inject(Router);
  readonly sales = signal<ApiDailySales | null>(null);
  readonly ranking = signal<ApiProductRanking[]>([]);
  readonly showCoupon = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly coupon = signal({ code: '', type: 'porcentaje' as 'porcentaje' | 'fijo', value: '', maxUses: '', minimum: '0', start: new Date().toISOString().slice(0, 10), end: new Date().toISOString().slice(0, 10), email: '' });

  ngOnInit() { void this.load(); }

  async load() {
    const today = new Date();
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    try {
      const [sales, ranking] = await Promise.all([this.api.dailySales(date), this.api.productRanking(date, date)]);
      this.sales.set(sales); this.ranking.set(ranking);
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudieron cargar los informes.'); }
  }

  async createCoupon() {
    const value = Number(String(this.coupon().value).replace(',', '.'));
    const maxUses = Number(this.coupon().maxUses);
    const minimum = Number(String(this.coupon().minimum).replace(',', '.'));
    if (!this.coupon().code.trim() || !Number.isFinite(value) || value <= 0 || !Number.isInteger(maxUses) || maxUses <= 0) { this.error.set('Completa código, valor y usos máximos.'); return; }
    const payload: CreateCoupon = {
      codigo: this.coupon().code.trim().toUpperCase(), tipo: this.coupon().type, valor: value,
      fechaInicio: `${this.coupon().start}T00:00:00`, fechaFin: `${this.coupon().end}T23:59:59`,
      maxUsos: maxUses, importeMinimo: Number.isFinite(minimum) ? minimum : 0,
      ...(this.coupon().email.trim() ? { emailCliente: this.coupon().email.trim() } : {}),
    };
    try { await this.api.createCoupon(payload); this.showCoupon.set(false); this.success.set(`Cupón ${payload.codigo} creado.`); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo crear el cupón.'); }
  }

  home() { void this.router.navigateByUrl('/administracion'); }
}
