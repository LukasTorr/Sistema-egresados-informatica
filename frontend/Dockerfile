# Frontend del Sistema de Seguimiento de Egresados ICCI (Angular servido con Nginx)
# Nginx entrega la aplicación y reenvía /api al contenedor del backend.

# ---------- 1) Compilación ----------
FROM node:22-bookworm-slim AS compilacion
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Configuración "production": usa src/environments/environment.prod.ts (apiUrl = /api)
RUN npm run build

# ---------- 2) Servidor web ----------
FROM nginx:1.27-alpine
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=compilacion /app/dist/egresados-uta/browser /usr/share/nginx/html
EXPOSE 80
