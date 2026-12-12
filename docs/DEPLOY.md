# Despliegue en OCI con GitHub Actions

En cada push a `main`, GitHub Actions:

1. Construye la imagen Docker y la sube a GitHub Container Registry (`ghcr.io/<usuario>/<repo>`).
2. Entra por SSH a la instancia y copia a `~/control-gastos` el `docker-compose.yml`, `schema.sql`, el `.env`
   armado con el secreto `PROD_ENV_FILE` y `site.caddy` (generado a partir de `SITE_ADDRESS`).
3. Ejecuta `docker compose up` de la **app** (Next.js) y aplica la migración del esquema.
4. Registra el sitio en el proxy compartido: copia `site.caddy` a `~/proxy/sites/control-gastos.caddy`
   y recarga Caddy, que obtiene el certificado HTTPS de Let's Encrypt.
5. Verifica `/api/health`.

La base de datos es MySQL HeatWave de OCI, en la misma VCN. El compose también trae un servicio
`mysql` opcional (perfil `db`) por si no tienes HeatWave.

### Proxy compartido

Varios proyectos comparten los puertos 80/443 de la instancia a través de un solo Caddy en `~/proxy`:

```
~/proxy/docker-compose.yml   → servicio caddy (puertos 80/443), en la red externa "proxy"
~/proxy/Caddyfile            → import sites/*.caddy
~/proxy/sites/*.caddy        → un archivo por proyecto; cada workflow escribe solo el suyo
```

El workflow falla a propósito si `~/proxy/docker-compose.yml` no existe. La app se une a la red
`proxy` con el alias `control-gastos-app`, y Caddy le reenvía el tráfico a `control-gastos-app:3000`.

## 1. Preparar la instancia (una sola vez)

```bash
# Tu usuario debe poder usar docker sin sudo
sudo usermod -aG docker $USER      # cierra la sesión SSH y vuelve a entrar
docker compose version             # necesitas Compose v2.20 o superior
```

Abre los puertos 80 y 443:

- **En la consola de OCI**: VCN → Security List (o NSG) de la subred → Ingress Rules → agrega
  TCP 80 y TCP 443 desde `0.0.0.0/0`.
- **En el firewall de la instancia**. Las imágenes de OCI traen reglas propias:
  ```bash
  # Ubuntu
  sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
  sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
  sudo netfilter-persistent save
  # Oracle Linux
  sudo firewall-cmd --permanent --add-service=http --add-service=https && sudo firewall-cmd --reload
  ```

Si la instancia tiene 1 GB de RAM (VM.Standard.E2.1.Micro), agrega swap para MySQL:
```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 2. Clave SSH para GitHub Actions

En tu PC, crea una clave exclusiva para el despliegue:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/oci_deploy -N "" -C "github-actions-deploy"
ssh-copy-id -i ~/.ssh/oci_deploy.pub ubuntu@IP_DE_TU_INSTANCIA   # o pega el .pub en ~/.ssh/authorized_keys
ssh -i ~/.ssh/oci_deploy ubuntu@IP_DE_TU_INSTANCIA docker ps     # debe funcionar sin sudo
```

## 3. Dominio

Crea un registro DNS **A** que apunte a la IP pública de la instancia. En producción es `gastos` en
la zona de `famsap.com` (Hostinger) → `https://gastos.famsap.com`. Créalo **antes** de desplegar.
Con eso Caddy obtiene el certificado HTTPS solo. La app Android **necesita HTTPS**, porque Android
bloquea HTTP plano por defecto.

**Sin dominio**, usa [sslip.io](https://sslip.io): `129-151-20-30.sslip.io` resuelve a `129.151.20.30`
(tu IP con guiones), y Caddy obtiene el certificado HTTPS igual que con un dominio propio:
`SITE_ADDRESS=129-151-20-30.sslip.io` y `COOKIE_SECURE=true`.

Solo para pruebas rápidas puedes usar HTTP plano por `http://IP` con `SITE_ADDRESS=:80` y `COOKIE_SECURE=false`.
En ese caso las contraseñas y tokens viajan sin cifrar, y la app Android necesita permitir tráfico
en texto plano.

## 4. Secretos en GitHub

Repo → **Settings → Environments → New environment** → `production`. Dentro, en **Environment secrets**:

| Secreto | Valor |
|---|---|
| `SSH_HOST` | IP pública de la instancia |
| `SSH_USER` | `ubuntu` (Ubuntu) u `opc` (Oracle Linux) |
| `SSH_PRIVATE_KEY` | contenido completo de `~/.ssh/oci_deploy` (la privada, sin `.pub`) |
| `SSH_PORT` | opcional, por defecto `22` |
| `PROD_ENV_FILE` | el `.env` de producción completo, en varias líneas (ver abajo) |

`PROD_ENV_FILE`, basado en [deploy/env.production.example](../deploy/env.production.example):

```env
SITE_ADDRESS=https://gastos.famsap.com
DB_HOST=<IP privada de HeatWave>
DB_PORT=3306
DB_NAME=control_gastos
DB_USER=gastos
DB_PASSWORD=<contraseña del usuario gastos>
DB_SSL=true
DB_SSL_REJECT_UNAUTHORIZED=false
MYSQL_ROOT_PASSWORD=<cualquier valor; el compose lo exige aunque no se use>
JWT_SECRET=<openssl rand -base64 48>
SESSION_DAYS=30
APP_TIMEZONE=America/Lima
```

HeatWave usa un certificado autofirmado. Con `DB_SSL=true` y `DB_SSL_REJECT_UNAUTHORIZED=false` la
conexión va cifrada sin verificar la CA. Con `DB_SSL=true` a secas, la conexión falla.

Genera cada valor con el comando indicado. **No reutilices el `JWT_SECRET` de desarrollo.** Si lo cambias
más adelante, se cierran todas las sesiones.

Variables opcionales en **Settings → Secrets and variables → Actions → Variables**:

| Variable | Para qué |
|---|---|
| `PLATFORMS` | Por defecto se construye para `linux/amd64,linux/arm64`. Pon solo `linux/arm64` (Ampere A1) o `linux/amd64` (E2/E4) para que el build tarde la mitad. Para saber cuál es la tuya, corre `uname -m` en la instancia (`aarch64` = arm64). |
| `DEPLOY_DIR` | Carpeta en el home del servidor, por defecto `control-gastos` |
| `PROXY_DIR` | Carpeta del proxy compartido, por defecto `proxy` |

### Usar el MySQL del compose en lugar de HeatWave

Agrega `COMPOSE_PROFILES=db`, pon `DB_HOST=mysql`, `DB_SSL=false` y un `MYSQL_ROOT_PASSWORD` real.
Los datos quedan en el volumen `control-gastos_mysql_data`. **`docker compose down -v` los borra.**

## 5. Subir el código y desplegar

```bash
git remote add origin git@github.com:<tu-usuario>/control-gastos-web.git
git push -u origin main
```

Sigue el progreso en la pestaña **Actions**. El primer build tarda más; los siguientes usan caché.
También puedes relanzarlo a mano con **Run workflow**.

## Operación en el servidor

```bash
cd ~/control-gastos
docker compose ps                     # estado
docker compose logs -f app            # logs de la app
docker compose restart app

cat ~/proxy/sites/control-gastos.caddy   # sitio registrado en el proxy
cd ~/proxy && docker compose logs caddy  # certificados y errores del proxy
```

Los respaldos de HeatWave se configuran en la consola de OCI (backups automáticos de la instancia de base de datos).
Los contenedores tienen `restart: unless-stopped`, así que vuelven solos si la instancia se reinicia.

## Volver a una versión anterior

Cada imagen queda etiquetada con el SHA del commit. En Actions, abre un despliegue anterior que haya
funcionado y elige **Re-run all jobs**. También puedes hacer `git revert` y push.
