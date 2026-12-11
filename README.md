# Coffee Station

Frontend de la aplicación de cafetería, desarrollado con Angular.

## Requisitos

- Node.js y npm compatibles con Angular 22.
- API REST disponible en `http://localhost:8081`.
- Base de datos del backend configurada y con datos iniciales cargados.

Este repositorio contiene solo el frontend. El backend y la base de datos se deben iniciar y configurar por separado.

## Puesta en marcha

1. Inicia la API desde el proyecto backend, siguiendo sus instrucciones de configuración.
2. Comprueba que responde:

   ```bash
   curl -i "http://localhost:8081/productos?page=0&size=3&sort=nombre,asc"
   ```

   La respuesta debe incluir una página de productos con los campos `content` y `totalElements`.

3. Instala las dependencias e inicia Angular desde esta carpeta:

   ```bash
   npm install
   npm start
   ```

4. Abre [http://localhost:4200](http://localhost:4200).

El servidor de desarrollo reenvía las peticiones de la API al puerto 8081 mediante `proxy.conf.json`. Mantén ambos servidores en ejecución.

## Datos simulados

La aplicación no incluye una API simulada ni datos de ejemplo para su uso en el navegador. Sin el backend, las secciones que dependen de la API no mostrarán datos. Los mocks de los archivos `*.spec.ts` se usan únicamente en las pruebas.

## Comandos

```bash
npm start       # Inicia el servidor de desarrollo
npm run build   # Compila la aplicación
npm run watch   # Compila al detectar cambios
npm test        # Ejecuta las pruebas
```

## Tecnologías

Angular 22, TypeScript, Angular Material, Bootstrap y RxJS.

## Imágenes de la carta

Los productos usan ilustraciones SVG locales según su categoría, ubicadas en `public/images/categories/`. No dependen de fotos externas.
