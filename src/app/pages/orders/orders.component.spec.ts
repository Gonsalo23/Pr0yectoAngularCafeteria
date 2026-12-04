import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { OrdersComponent } from './orders.component';

describe('OrdersComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OrdersComponent],
      providers: [provideRouter([]), { provide: CafeteriaApiService, useValue: {} }],
    }).compileComponents();
  });

  it('creates the order management page', () => {
    const fixture = TestBed.createComponent(OrdersComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
