import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { ClientComponent } from './client.component';

describe('ClientComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ClientComponent],
      providers: [provideRouter([]), { provide: CafeteriaApiService, useValue: {} }],
    }).compileComponents();
  });

  it('creates the customer homepage', () => {
    const fixture = TestBed.createComponent(ClientComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
