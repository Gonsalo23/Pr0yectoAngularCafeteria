import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { AuthSessionService } from '../../auth-session.service';
import { ApiOrder } from '../../models/coffeestation.models';
import { BaristaComponent } from './barista.component';

describe('BaristaComponent', () => {
  const pendingOrder: ApiOrder = {
    id: 1,
    numeroTurno: 3,
    fecha: '2026-12-07T10:00:00',
    estado: 'pendiente',
    clienteId: 8,
    lineas: [{ productoId: 2, productoNombre: 'Café solo', cantidad: 1, precioUnitario: 1.5, subtotal: 1.5 }],
  };
  const api = {
    listOrders: vi.fn(),
    getOrder: vi.fn(),
    changeOrderState: vi.fn(),
  };

  beforeEach(async () => {
    api.listOrders.mockReset().mockResolvedValue([pendingOrder]);
    api.getOrder.mockReset().mockResolvedValue(pendingOrder);
    api.changeOrderState.mockReset();
    await TestBed.configureTestingModule({
      imports: [BaristaComponent],
      providers: [
        provideRouter([]),
        { provide: CafeteriaApiService, useValue: api },
        { provide: AuthSessionService, useValue: { name: () => 'Barista', clear: vi.fn() } },
      ],
    }).compileComponents();
  });

  it('renders the next state as the button label without an icon', async () => {
    const fixture = TestBed.createComponent(BaristaComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.orders()).toHaveLength(1));
    fixture.detectChanges();

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.barista-advance');
    expect(api.listOrders).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.barista-action-label p')?.textContent).toContain('En preparación');
    expect(button.textContent).toContain('En preparación');
    expect(button.querySelector('svg')).toBeNull();
  });

  it('loads full order details when the initial queue response is summarized', async () => {
    api.listOrders.mockResolvedValueOnce([{ ...pendingOrder, lineas: [] }]);
    api.getOrder.mockResolvedValueOnce(pendingOrder);

    const fixture = TestBed.createComponent(BaristaComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.orders()[0]?.lineas.length).toBe(1));
    fixture.detectChanges();

    expect(api.getOrder).toHaveBeenCalledWith(pendingOrder.id);
    expect(fixture.nativeElement.querySelector('.barista-line-name')?.textContent).toContain('Café solo');
    expect(fixture.nativeElement.querySelector('.barista-advance')?.textContent).toContain('En preparación');
  });

  it('labels each action with its destination state', () => {
    const fixture = TestBed.createComponent(BaristaComponent);

    expect(fixture.componentInstance.actionLabel('pendiente')).toBe('En preparación');
    expect(fixture.componentInstance.actionLabel('en_preparacion')).toBe('Listo para recoger');
    expect(fixture.componentInstance.actionLabel('listo')).toBe('Entregado');
  });

  it('updates the order to preparation when the barista starts it', async () => {
    const fixture = TestBed.createComponent(BaristaComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.orders()).toHaveLength(1));
    api.changeOrderState.mockResolvedValue({ ...pendingOrder, estado: 'en_preparacion' });

    await fixture.componentInstance.advanceOrder(pendingOrder);

    expect(api.changeOrderState).toHaveBeenCalledWith(pendingOrder.id, 'en_preparacion');
    expect(fixture.componentInstance.orders()[0].estado).toBe('en_preparacion');
  });
});
