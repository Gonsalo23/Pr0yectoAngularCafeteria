import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthSessionService } from '../../auth-session.service';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { ClientOrdersComponent } from './client-orders.component';

describe('ClientOrdersComponent', () => {
  const api = {
    listOrders$: () => of({
      content: [{
        id: 12,
        numeroTurno: 3,
        fecha: '2026-12-04T10:00:00',
        estado: 'en_preparacion',
        clienteId: 7,
        lineas: [{ productoId: 2, productoNombre: 'Café cortado', cantidad: 2, precioUnitario: 1.5, subtotal: 3 }],
      }],
      totalElements: 1,
    }),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ClientOrdersComponent],
      providers: [
        provideRouter([]),
        { provide: CafeteriaApiService, useValue: api },
        { provide: AuthSessionService, useValue: { name: signal('Ada'), clear: () => undefined } },
      ],
    }).compileComponents();
  });

  it('expands order details inline in the customer order card', async () => {
    const fixture = TestBed.createComponent(ClientOrdersComponent);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Turno #3');
    expect(fixture.nativeElement.textContent).toContain('En preparación');
    expect(fixture.nativeElement.textContent).not.toContain('Café cortado');

    fixture.nativeElement.querySelector('.order-details-toggle').click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Café cortado');
    expect(fixture.nativeElement.textContent).toContain('3,00 €');

    fixture.nativeElement.querySelector('.order-details-toggle').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Café cortado');
  });
});
