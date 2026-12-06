# 🚀 Future BRTS - Hostinger Deployment Guide

Complete deployment guide for hosting Future BRTS on Hostinger (Shared Hosting, VPS, or Cloud).

---

## 📋 Deployment Options Overview

| Option | Frontend | Backend | Databases | Best For |
|--------|----------|---------|-----------|----------|
| **Shared Hosting** | ✅ Static files | ❌ Not supported | External only | Simple landing pages |
| **VPS (Recommended)** | ✅ Nginx + Static | ✅ Docker | External managed | Full production |
| **Node.js Hosting** | ✅ Static | ✅ Node.js | External managed | Simpler backend |
| **Cloud Hosting** | ✅ Static | ✅ Docker | External managed | Scalable production |

---

## 🎯 RECOMMENDED: Hostinger VPS with Docker

**Why VPS?**
- Full control over Node.js backend
- WebSocket support for real-time features
- ERP integration webhooks
- AI worker processes
- SSL/Let's Encrypt integration

---

## 📦 PART 1: FRONTEND DEPLOYMENT (All Options)

### 1.1 Build Production Bundle

```bash
cd frontend

# Use Hostinger production environment
cp .env.hostinger .env.production

# Edit .env.production with your API URL
# VITE_API_URL=https://api.yourdomain.com

# Build
npm run build
```

### 1.2 Verify Build Output

```bash
ls -la dist/
# Should contain: index.html, assets/, sw.js, manifest.json, etc.
```

### 1.3 Deploy to Hostinger

#### Option A: Shared Hosting (Static Only)
```bash
# 1. Zip the dist folder
cd dist && zip -r ../futurebrts-frontend.zip . && cd ..

# 2. Upload via Hostinger File Manager:
#    - Login to hPanel → File Manager → public_html
#    - Upload futurebrts-frontend.zip
#    - Extract → Move contents to public_html/
#    - Upload hostinger-htaccess.txt as .htaccess
```

#### Option B: VPS (with Nginx)
```bash
# Copy dist to VPS
rsync -avz dist/ user@your-vps-ip:/var/www/futurebrts/frontend/
```

---

## 🐳 PART 2: BACKEND DEPLOYMENT (VPS Only)

### 2.1 Prepare VPS

```bash
# SSH into your Hostinger VPS
ssh root@your-vps-ip

# Update system
apt update && apt upgrade -y

# Install Docker & Docker Compose
curl -fsSL https://get.docker.com | sh
usermod -aG docker $USER
# Logout and login again

# Install Docker Compose plugin
apt install -y docker-compose-plugin
```

### 2.2 Deploy Backend

```bash
# On VPS, clone or upload the backend
cd /opt
git clone <your-repo> future-brts
cd future-brts/backend/api_gateway

# Copy environment template
cp .env.hostinger .env

# EDIT .env WITH ALL YOUR SECRETS!
nano .env
```

### 2.3 Generate Required Secrets

```bash
# Run these commands to generate secure secrets:
openssl rand -base64 32  # JWT_ACCESS_SECRET
openssl rand -base64 32  # JWT_REFRESH_SECRET
openssl rand -hex 32     # ENCRYPTION_KEY
openssl rand -base64 32  # SYSTEM_INTERNAL_KEY
openssl rand -base64 24  # MONGO_ROOT_PASSWORD
openssl rand -base64 24  # REDIS_PASSWORD
```

### 2.4 Configure External Databases (REQUIRED for Production)

**DO NOT use local containers for production databases!**

| Service | Recommended Provider | Setup |
|---------|---------------------|-------|
| MongoDB | MongoDB Atlas (Free M0) | Create cluster → Get connection string |
| Redis | Redis Cloud (Free 30MB) | Create database → Get URL |
| PostgreSQL | Supabase / Neon / Hostinger Managed | Create DB → Get connection string |

Update `.env` with managed service URLs:
```env
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/future-os
REDIS_URL=redis://user:pass@host:port
```

### 2.5 Get ERP Integration Secrets (OW-12)

**CRITICAL: Required before deployment**

Ask ERP super admin to run these 3 API calls:
1. `POST /admin/erp/oauth/client` → Returns `ERP_SSO_CLIENT_SECRET`
2. `POST /admin/erp/webhook/secret` → Returns `ERP_WEBHOOK_SECRET`
3. `POST /admin/erp/results/secret` → Returns `ERP_RESULTS_SECRET`

Fill these in `.env`:
```env
ERP_SSO_CLIENT_SECRET=actual_secret_from_call_1
ERP_WEBHOOK_SECRET=actual_secret_from_call_2
ERP_RESULTS_SECRET=actual_secret_from_call_3
```

### 2.6 Get AI API Keys (OW-8)

```env
GROQ_API_KEY=gsk_xxxxxxxxxxxxxxxxxxxxxxxx  # From console.groq.com
NVIDIA_API_KEY=nvapi-xxxxxxxxxxxxxxxxxxxxx  # From NGC NVIDIA
```

### 2.7 Deploy with Docker Compose

```bash
# Build and start
docker-compose -f docker-compose.hostinger.yml up -d --build

# Check status
docker-compose -f docker-compose.hostinger.yml ps

# View logs
docker-compose -f docker-compose.hostinger.yml logs -f api
```

### 2.8 Setup Nginx & SSL

```bash
# Install nginx (if not using containerized nginx)
apt install -y nginx certbot python3-certbot-nginx

# Copy nginx config
cp nginx-hostinger.conf /etc/nginx/sites-available/futurebrts
ln -s /etc/nginx/sites-available/futurebrts /etc/nginx/sites-enabled/
rm /etc/nginx/sites-enabled/default

# Test config
nginx -t

# Get SSL certificates
certbot --nginx -d futurebrts.com -d www.futurebrts.com -d api.futurebrts.com

# Reload nginx
systemctl reload nginx
```

---

## 🔧 PART 3: POST-DEPLOYMENT CONFIGURATION

### 3.1 DNS Configuration

In Hostinger hPanel → Domains → DNS Zone:

| Type | Name | Value | TTL |
|------|------|-------|-----|
| A | @ | YOUR_VPS_IP | 3600 |
| A | www | YOUR_VPS_IP | 3600 |
| A | api | YOUR_VPS_IP | 3600 |
| CNAME | @ | futurebrts.com | 3600 |

### 3.2 Verify Deployment

```bash
# Test frontend
curl -I https://futurebrts.com

# Test API health
curl https://api.futurebrts.com/health

# Test ERP webhook endpoint
curl -X POST https://api.futurebrts.com/api/erp/events \
  -H "Content-Type: application/json" \
  -d '{"test": true}'
```

### 3.3 Configure Admin Panel

1. Login to `https://futurebrts.com/admin`
2. Go to **SEO Manager** → Configure:
   - Site Title, Meta Description
   - Google Analytics ID
   - Google Search Console ID
   - AdSense Client ID
   - Meta Pixel ID
3. Go to **Google Services** → Configure:
   - All marketing IDs
4. Go to **AI Config** → Add API keys if needed

---

## 🔒 PART 4: SECURITY CHECKLIST

- [ ] All `.env` secrets generated with `openssl rand`
- [ ] MongoDB Atlas: Network access restricted to VPS IP
- [ ] Redis Cloud: Password authentication enabled
- [ ] VPS Firewall: Only ports 80, 443, 22 open
- [ ] SSH: Key-based auth only, root login disabled
- [ ] Fail2ban installed for SSH protection
- [ ] Regular backups configured (MongoDB Atlas auto-backup)
- [ ] Monitoring: UptimeRobot / BetterStack for health checks

---

## 📊 PART 5: MONITORING & MAINTENANCE

### 5.1 Health Checks

```bash
# API Health
curl https://api.futurebrts.com/health

# Database connectivity (in API logs)
docker-compose -f docker-compose.hostinger.yml logs api | grep -i "mongo\|redis"

# Disk space
df -h

# Memory/CPU
docker stats
```

### 5.2 Updates

```bash
# Frontend update
cd frontend && npm run build && rsync -avz dist/ user@vps:/var/www/futurebrts/frontend/

# Backend update
cd /opt/future-brts/backend/api_gateway
git pull
docker-compose -f docker-compose.hostinger.yml up -d --build
```

### 5.3 Backup Strategy

```bash
# MongoDB Atlas: Automatic daily backups (configure in Atlas)
# Redis: Not critical (cache/sessions)
# Application code: Git repository
# SSL certs: Let's Encrypt auto-renewal (certbot timer)
```

---

## 🚨 TROUBLESHOOTING

### Frontend not loading / 404 on refresh
- Check `.htaccess` exists in `public_html/`
- Verify `RewriteEngine On` in Apache config
- Check nginx `try_files $uri $uri/ /index.html;`

### API CORS errors
- Verify `FRONTEND_URL` in backend `.env` matches exactly
- Check nginx `proxy_set_header Origin` forwarding

### WebSocket connection failed
- Ensure nginx has `proxy_set_header Upgrade` and `Connection "upgrade"`
- Check `VITE_SOCKET_URL` uses `wss://` not `ws://`

### ERP webhook not receiving events
- Verify `ERP_EVENTS_WEBHOOK_URL` is accessible from ERP
- Check HMAC signature verification in logs
- Ensure ERP super admin configured webhook URL correctly

### Database connection failed
- Use managed service URLs (not localhost)
- Check VPS IP whitelisted in MongoDB Atlas / Redis Cloud
- Verify credentials in `.env`

---

## 📞 SUPPORT CONTACTS

| Issue | Contact |
|-------|---------|
| Hosting/Server | Hostinger Support (hPanel → Help) |
| Domain/SSL | Hostinger Support |
| ERP Integration | ERP Team (Contract v2.2) |
| Application Bugs | Development Team |
| Database | MongoDB Atlas / Redis Cloud Support |

---

## ✅ DEPLOYMENT CHECKLIST

### Pre-Deployment
- [ ] Frontend builds without errors (`npm run build`)
- [ ] Backend TypeScript compiles (`npx tsc --noEmit`)
- [ ] All environment variables documented
- [ ] ERP secrets obtained (OW-12)
- [ ] AI API keys obtained (OW-8)
- [ ] Managed databases created (Atlas, Redis Cloud)

### Deployment
- [ ] VPS provisioned and secured
- [ ] Docker & Docker Compose installed
- [ ] Backend `.env` configured with ALL secrets
- [ ] Docker images built and running
- [ ] Nginx configured and SSL certificates obtained
- [ ] Frontend deployed to `/var/www/futurebrts/frontend/`
- [ ] DNS records pointing to VPS IP

### Post-Deployment
- [ ] Frontend loads at `https://futurebrts.com`
- [ ] API health check passes
- [ ] Admin panel accessible
- [ ] ERP webhook test successful
- [ ] WebSocket connections work
- [ ] PWA install prompt works
- [ ] Analytics/SEO tags verified in page source
- [ ] Monitoring alerts configured

---

## 🎉 DEPLOYMENT COMPLETE!

Once all checklist items are ✅:

**Your Future BRTS platform is live at:**
- **Frontend:** https://futurebrts.com
- **API:** https://api.futurebrts.com
- **Admin:** https://futurebrts.com/admin

**Next Steps:**
1. Share `docs/integration/` with BRTS team for their implementation
2. Begin joint testing on `_test` databases with `AI_MODE=off`
3. Configure production AI keys when ready (OW-8)
4. Schedule DPDP legal review (OW-9)

---

*Generated for Hostinger Deployment | Future BRTS Team*