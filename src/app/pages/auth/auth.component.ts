import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { AuthRole, AuthSessionService } from '../../auth-session.service';
import { isValidSpanishDni } from '../../shared/dni.util';

@Component({
  selector: 'app-auth',
  imports: [FormsModule, MatButtonModule, MatCardModule, MatFormFieldModule, MatInputModule],
  templateUrl: './auth.component.html',
  styleUrl: './auth.component.css',
})
export class AuthComponent {
  private readonly api = inject(CafeteriaApiService);
  private readonly session = inject(AuthSessionService);
  private readonly router = inject(Router);
  readonly mode = signal<'login' | 'register'>('login');
  readonly name = signal('');
  readonly dni = signal('');
  readonly email = signal('');
  readonly password = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly success = signal('');

  async enter() {
    if (!this.email().trim() || !this.password()) {
      this.error.set('Introduce tu correo y contraseña.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const response = await this.api.login(this.email().trim(), this.password());
      const role = this.parseRole(response.rol);
      this.session.start({ token: response.token, name: response.nombre, email: this.email().trim(), role, expiresInSeconds: response.expiraEnSegundos });
      const route = role === 'CLIENTE' ? '/cliente' : role === 'BARISTA' ? '/barista' : '/administracion';
      await this.router.navigateByUrl(route);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo iniciar sesión.');
    } finally {
      this.busy.set(false);
    }
  }

  async register() {
    const dni = this.dni().trim().toUpperCase();
    if (!this.name().trim() || !this.email().trim() || this.password().length < 8) {
      this.error.set('Completa nombre, correo y una contraseña de al menos 8 caracteres.');
      return;
    }
    if (!isValidSpanishDni(dni)) {
      this.error.set('Introduce un DNI válido con 8 números y su letra correcta.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.register(this.name().trim(), dni, this.email().trim(), this.password());
      this.dni.set('');
      this.password.set('');
      this.mode.set('login');
      this.success.set('Cuenta creada. Ya puedes iniciar sesión.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo registrar la cuenta.');
    } finally {
      this.busy.set(false);
    }
  }

  logout() { void this.router.navigateByUrl('/inicio'); }

  private parseRole(role: string): AuthRole {
    const normalized = role.toUpperCase();
    if (normalized === 'ADMIN' || normalized === 'BARISTA' || normalized === 'CLIENTE') return normalized;
    throw new Error('El backend devolvió un rol no reconocido.');
  }
}
