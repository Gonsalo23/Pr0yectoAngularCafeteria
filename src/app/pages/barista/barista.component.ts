import { Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { AuthSessionService } from '../../auth-session.service';
import { ApiOrder } from '../../models/coffeestation.models';

@Component({
  selector: 'app-barista',
  imports: [MatButtonModule],
  templateUrl: './barista.component.html',
  styleUrl: './barista.component.css',
})
export class BaristaComponent implements OnInit {
  private readonly api = inject(CafeteriaApiService);
  private readonly session = inject(AuthSessionService);
  private readonly router = inject(Router);
  readonly orders = signal<ApiOrder[]>([]);
  readonly error = signal('');

  ngOnInit() { void this.load(); }
  async load() { try { this.orders.set(await this.api.listOrders()); } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo cargar la cola.'); } }
  ordersUrl() { void this.router.navigateByUrl('/pedidos'); }
  menu() { void this.router.navigateByUrl('/carta'); }
  logout() { this.session.clear(); void this.router.navigateByUrl('/inicio'); }
}
