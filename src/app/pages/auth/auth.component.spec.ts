import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { AuthComponent } from './auth.component';

describe('AuthComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AuthComponent],
      providers: [provideRouter([]), { provide: CafeteriaApiService, useValue: {} }],
    }).compileComponents();
  });

  it('creates the login and registration page', () => {
    const fixture = TestBed.createComponent(AuthComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
