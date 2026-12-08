import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { AuthSessionService } from '../../auth-session.service';
import { ApiOrder } from '../../models/coffeestation.models';
import { OrdersComponent } from './orders.component';

describe('OrdersComponent', () => {
  const order: ApiOrder = {
    id: 12,
    numeroTurno: 3,
    fecha: '2026-12-08T10:00:00',
    estado: 'en_preparacion',
    clienteId: 7,
    lineas: [],
  };
  const api = {
    listOrders: vi.fn(),
    getOrder: vi.fn(),
  };

  beforeEach(async () => {
    api.listOrders.mockReset().mockResolvedValue([order]);
    api.getOrder.mockReset();
    await TestBed.configureTestingModule({
      imports: [OrdersComponent],
      providers: [
        provideRouter([]),
        { provide: CafeteriaApiService, useValue: api },
        { provide: AuthSessionService, useValue: { role: () => 'BARISTA' } },
      ],
    }).compileComponents();
  });

  it('creates the order management page', () => {
    const fixture = TestBed.createComponent(OrdersComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('opens the details when the user clicks the visible order-detail button', async () => {
    let resolveDetails!: (details: ApiOrder) => void;
    api.getOrder.mockReturnValue(new Promise<ApiOrder>((resolve) => { resolveDetails = resolve; }));
    const fixture = TestBed.createComponent(OrdersComponent);
    fixture.componentInstance.orders.set([order]);
    fixture.detectChanges();

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.orders-detail-toggle');
    expect(button).toBeTruthy();
    expect(button.textContent).toContain('Detalles del pedido');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    button.click();
    fixture.detectChanges();
    expect(api.getOrder).toHaveBeenCalledWith(order.id);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.textContent).toContain('Cargando líneas del pedido');

    resolveDetails({
      ...order,
      lineas: [{ productoId: 2, productoNombre: 'Café solo', cantidad: 2, precioUnitario: 1.5, subtotal: 3 }],
      total: 3,
    });
    await vi.waitFor(() => expect(fixture.componentInstance.detailLoading()).toBe(false));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Café solo');
    expect(fixture.nativeElement.textContent).toContain('3,00 €');
  });

  it('shows the returned order lines under the selected order card', async () => {
    const details: ApiOrder = {
      ...order,
      lineas: [{ productoId: 2, productoNombre: 'Café solo', cantidad: 2, precioUnitario: 1.5, subtotal: 3 }],
      total: 3,
    };
    api.getOrder.mockResolvedValue(details);
    const fixture = TestBed.createComponent(OrdersComponent);
    fixture.componentInstance.orders.set([order]);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.orders-detail-toggle').click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.detailLoading()).toBe(false));
    fixture.detectChanges();

    expect(fixture.componentInstance.detail()?.lineas).toEqual(details.lineas);
    expect(fixture.componentInstance.detailLoading()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Café solo');
    expect(fixture.nativeElement.textContent).toContain('3,00 €');
    expect(fixture.nativeElement.querySelectorAll('.orders-inline-detail li')).toHaveLength(1);
  });

  it('reports inside the order card when the server omits its lines', async () => {
    api.getOrder.mockResolvedValue({ ...order, numeroTurno: 3, lineas: [] });
    const fixture = TestBed.createComponent(OrdersComponent);
    fixture.componentInstance.orders.set([order]);
    fixture.componentInstance.toggleDetail(order);
    await vi.waitFor(() => expect(fixture.componentInstance.detailLoading()).toBe(false));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.orders-inline-detail h3')?.textContent).toContain('Turno #3');
    expect(fixture.nativeElement.querySelector('.orders-inline-detail-message')?.textContent).toContain('El servidor no ha devuelto');
  });
});
