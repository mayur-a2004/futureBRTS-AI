#!/bin/bash
# ============================================================
# Future BRTS - Hostinger Deployment Script (Frontend)
# ============================================================
# Usage: ./deploy-hostinger.sh [ftp|sftp|rsync] [host] [user] [remote_path]
# Example: ./deploy-hostinger.sh sftp futurebrts.com user@futurebrts.com /public_html
# ============================================================

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
BUILD_DIR="dist"
BACKUP_DIR="dist-backup-$(date +%Y%m%d-%H%M%S)"

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}  Future BRTS - Hostinger Deployment    ${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# Parse arguments
DEPLOY_METHOD=${1:-"help"}
HOST=${2:-""}
USER=${3:-""}
REMOTE_PATH=${4:-"/public_html"}

show_help() {
    echo "Usage: $0 [method] [host] [user] [remote_path]"
    echo ""
    echo "Methods:"
    echo "  ftp      - Deploy via FTP (requires lftp)"
    echo "  sftp     - Deploy via SFTP (requires ssh access)"
    echo "  rsync    - Deploy via rsync (requires ssh access)"
    echo "  zip      - Create deployment zip file only"
    echo "  help     - Show this help"
    echo ""
    echo "Examples:"
    echo "  $0 sftp futurebrts.com user@futurebrts.com /public_html"
    echo "  $0 ftp ftp.futurebrts.com ftpuser /public_html"
    echo "  $0 rsync futurebrts.com user@futurebrts.com /public_html"
    echo "  $0 zip"
    echo ""
    echo "Prerequisites:"
    echo "  - For FTP: lftp (apt install lftp / brew install lftp)"
    echo "  - For SFTP/RSYNC: SSH access to Hostinger VPS/hosting"
    echo ""
}

create_zip() {
    echo -e "${YELLOW}Creating deployment package...${NC}"
    ZIP_NAME="futurebrts-frontend-$(date +%Y%m%d-%H%M%S).zip"

    # Create zip with proper structure
    cd "$BUILD_DIR"
    zip -r "../$ZIP_NAME" . -x "*.map" "*.DS_Store" "Thumbs.db"
    cd ..

    echo -e "${GREEN}✓ Deployment package created: $ZIP_NAME${NC}"
    echo -e "${BLUE}Upload this zip to Hostinger File Manager and extract in public_html${NC}"
    return 0
}

deploy_ftp() {
    if [ -z "$HOST" ] || [ -z "$USER" ]; then
        echo -e "${RED}Error: FTP requires host and user${NC}"
        show_help
        exit 1
    fi

    read -s -p "FTP Password: " FTP_PASS
    echo ""

    echo -e "${YELLOW}Deploying via FTP to $HOST...${NC}"

    lftp -c "
        set ftp:ssl-allow no
        open -u $USER,$FTP_PASS $HOST
        mirror -R --verbose --delete --exclude-glob *.map $BUILD_DIR $REMOTE_PATH
        quit
    "

    echo -e "${GREEN}✓ FTP deployment complete${NC}"
}

deploy_sftp() {
    if [ -z "$HOST" ] || [ -z "$USER" ]; then
        echo -e "${RED}Error: SFTP requires host and user${NC}"
        show_help
        exit 1
    fi

    echo -e "${YELLOW}Deploying via SFTP to $USER@$HOST:$REMOTE_PATH...${NC}"

    # Create remote directory if not exists
    ssh "$USER@$HOST" "mkdir -p $REMOTE_PATH"

    # Deploy with rsync over SSH (more efficient than sftp)
    rsync -avz --delete --exclude='*.map' --exclude='.DS_Store' \
        "$BUILD_DIR/" "$USER@$HOST:$REMOTE_PATH/"

    echo -e "${GREEN}✓ SFTP/rsync deployment complete${NC}"
}

deploy_rsync() {
    if [ -z "$HOST" ] || [ -z "$USER" ]; then
        echo -e "${RED}Error: rsync requires host and user${NC}"
        show_help
        exit 1
    fi

    echo -e "${YELLOW}Deploying via rsync to $USER@$HOST:$REMOTE_PATH...${NC}"

    rsync -avz --delete --exclude='*.map' --exclude='.DS_Store' \
        --chmod=D755,F644 \
        "$BUILD_DIR/" "$USER@$HOST:$REMOTE_PATH/"

    echo -e "${GREEN}✓ rsync deployment complete${NC}"
}

# Main execution
case "$DEPLOY_METHOD" in
    ftp)
        deploy_ftp
        ;;
    sftp)
        deploy_sftp
        ;;
    rsync)
        deploy_rsync
        ;;
    zip)
        create_zip
        ;;
    help|*)
        show_help
        ;;
esac

echo ""
echo -e "${BLUE}========================================${NC}"
echo -e "${GREEN}Deployment finished!${NC}"
echo -e "${BLUE}========================================${NC}"