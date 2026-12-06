#!/bin/bash
# ============================================================
# Future BRTS - Hostinger VPS Quick Deploy Script
# ============================================================
# Run on fresh Ubuntu 22.04/24.04 VPS as root
# ============================================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}  Future BRTS - VPS Auto Setup          ${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# Check if running as root
if [ "$EUID" -ne 0 ]; then
    echo -e "${RED}Please run as root: sudo ./deploy-vps.sh${NC}"
    exit 1
fi

# Get domain name
read -p "Enter your domain (e.g., futurebrts.com): " DOMAIN
if [ -z "$DOMAIN" ]; then
    echo -e "${RED}Domain is required${NC}"
    exit 1
fi

API_DOMAIN="api.$DOMAIN"

echo -e "${YELLOW}Setting up VPS for $DOMAIN and $API_DOMAIN...${NC}"

# 1. System Update
echo -e "${BLUE}[1/8] Updating system...${NC}"
apt update && apt upgrade -y

# 2. Install Docker
echo -e "${BLUE}[2/8] Installing Docker...${NC}"
curl -fsSL https://get.docker.com | sh
apt install -y docker-compose-plugin

# 3. Install Nginx & Certbot
echo -e "${BLUE}[3/8] Installing Nginx & Certbot...${NC}"
apt install -y nginx certbot python3-certbot-nginx ufw fail2ban

# 4. Configure Firewall
echo -e "${BLUE}[4/8] Configuring firewall...${NC}"
ufw allow 22/tcp   # SSH
ufw allow 80/tcp   # HTTP
ufw allow 443/tcp  # HTTPS
ufw --force enable

# 5. Configure Fail2ban
echo -e "${BLUE}[5/8] Configuring Fail2ban...${NC}"
cat > /etc/fail2ban/jail.local << 'EOF'
[DEFAULT]
bantime = 3600
findtime = 600
maxretry = 3

[sshd]
enabled = true
port = ssh
filter = sshd
logpath = /var/log/auth.log
maxretry = 3
EOF
systemctl restart fail2ban

# 6. Create project directory
echo -e "${BLUE}[6/8] Creating project structure...${NC}"
mkdir -p /opt/future-brts
mkdir -p /var/www/futurebrts/frontend
mkdir -p /etc/nginx/ssl

# 7. Deploy Application
echo -e "${BLUE}[7/8] Deploying application...${NC}"
cd /opt/future-brts

# If repo exists, pull; else clone
if [ -d ".git" ]; then
    git pull
else
    echo -e "${YELLOW}Clone your repository:${NC}"
    echo "git clone <your-repo-url> ."
    echo "Then run this script again."
    exit 1
fi

# Copy frontend build
if [ -d "frontend/dist" ]; then
    cp -r frontend/dist/* /var/www/futurebrts/frontend/
else
    echo -e "${RED}Frontend dist not found! Run 'npm run build' in frontend first.${NC}"
    exit 1
fi

# Copy nginx config
cp backend/api_gateway/nginx-hostinger.conf /etc/nginx/sites-available/futurebrts
sed -i "s/futurebrts.com/$DOMAIN/g" /etc/nginx/sites-available/futurebrts
sed -i "s/api.futurebrts.com/$API_DOMAIN/g" /etc/nginx/sites-available/futurebrts

ln -sf /etc/nginx/sites-available/futurebrts /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default

# Test nginx config
nginx -t

# 8. Get SSL Certificates
echo -e "${BLUE}[8/8] Getting SSL certificates...${NC}"
certbot --nginx -d "$DOMAIN" -d "www.$DOMAIN" -d "$API_DOMAIN" --non-interactive --agree-tos --email admin@"$DOMAIN" --redirect

# Setup auto-renewal
systemctl enable certbot.timer
systemctl start certbot.timer

# Start application
cd /opt/future-brts/backend/api_gateway

if [ ! -f ".env" ]; then
    echo -e "${YELLOW}Creating .env from template...${NC}"
    cp .env.hostinger .env
    echo -e "${RED}IMPORTANT: Edit /opt/future-brts/backend/api_gateway/.env with all secrets!${NC}"
    echo -e "${RED}Then run: docker-compose -f docker-compose.hostinger.yml up -d --build${NC}"
else
    docker-compose -f docker-compose.hostinger.yml up -d --build
fi

# Final status
echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  VPS Setup Complete!                   ${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "${YELLOW}Next Steps:${NC}"
echo "1. Edit .env with all secrets:"
echo "   nano /opt/future-brts/backend/api_gateway/.env"
echo ""
echo "2. Start backend:"
echo "   cd /opt/future-brts/backend/api_gateway"
echo "   docker-compose -f docker-compose.hostinger.yml up -d --build"
echo ""
echo "3. Verify deployment:"
echo "   curl -I https://$DOMAIN"
echo "   curl https://$API_DOMAIN/health"
echo ""
echo "4. Configure DNS in Hostinger hPanel:"
echo "   A    @        $(curl -s ifconfig.me)"
echo "   A    www      $(curl -s ifconfig.me)"
echo "   A    api      $(curl -s ifconfig.me)"
echo ""
echo -e "${BLUE}Logs:${NC}"
echo "   docker-compose -f docker-compose.hostinger.yml logs -f"
echo "   journalctl -u nginx -f"