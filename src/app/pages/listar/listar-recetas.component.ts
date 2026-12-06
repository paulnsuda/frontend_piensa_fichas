import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { RecetaService } from '../../services/recetas.service';
import { AuthService } from '../../guards/auth.service';

@Component({
  standalone: true,
  selector: 'app-listar-recetas',
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './listar-recetas.component.html',
  styleUrls: ['./listar-recetas.component.css'],
})
export class ListarRecetasComponent implements OnInit {
  private recetaService = inject(RecetaService);
  private authService = inject(AuthService);

  recetas: any[] = [];
  esProfesor = this.authService.isProfesor();

  /** Emails únicos de los autores (solo se usa para el filtro del profesor). */
  autores: string[] = [];
  filtroAutor = '';  // '' = Todos

  ngOnInit(): void {
    this.recetaService.findAll().subscribe({
      next: (data: any[]) => {
        this.recetas = data;
        this.autores = [...new Set(
          data.map(r => r.usuario?.email).filter((e): e is string => !!e)
        )].sort();
      },
      error: () => alert('Error al cargar recetas'),
    });
  }

  get recetasFiltradas(): any[] {
    if (!this.esProfesor || !this.filtroAutor) { return this.recetas; }
    return this.recetas.filter(r => r.usuario?.email === this.filtroAutor);
  }
}
