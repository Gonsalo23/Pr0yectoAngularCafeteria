import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { BaristaComponent } from './barista.component';

describe('BaristaComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BaristaComponent],
      providers: [provideRouter([]), { provide: CafeteriaApiService, useValue: {} }],
    }).compileComponents();
  });

  it('creates the barista queue page', () => {
    const fixture = TestBed.createComponent(BaristaComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
