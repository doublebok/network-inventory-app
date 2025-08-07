# Deployment Guide - Network Inventory Management System

This guide provides detailed instructions for deploying the Network Inventory Management System on Ubuntu Server.

## 🎯 Prerequisites

### System Requirements
- **OS**: Ubuntu Server 20.04 LTS or higher
- **RAM**: Minimum 2GB, Recommended 4GB+
- **Storage**: Minimum 10GB free space
- **CPU**: 2 cores minimum, 4 cores recommended
- **Network**: Internet access for package installation

### Software Requirements
- Node.js 18.x or higher
- PostgreSQL 12+ or higher
- Git
- Nginx (optional, for reverse proxy)

## 🚀 Quick Deployment

### Step 1: Server Preparation

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install essential packages
sudo apt install -y curl wget git unzip software-properties-common
```

### Step 2: Clone and Setup

```bash
# Clone the repository
git clone <repository-url>
cd network-inventory-app

# Make setup script executable
chmod +x setup.sh

# Run the automated setup
./setup.sh
```

### Step 3: Verify Installation

```bash
# Check service status
sudo systemctl status network-inventory-backend
sudo systemctl status network-inventory-frontend

# Check if ports are listening
sudo netstat -tlnp | grep -E ':(3000|5000)'
```

## 🔧 Manual Deployment

### Step 1: Install Node.js

```bash
# Add NodeSource repository
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -

# Install Node.js
sudo apt install -y nodejs

# Verify installation
node --version
npm --version
```

### Step 2: Install PostgreSQL

```bash
# Install PostgreSQL
sudo apt install -y postgresql postgresql-contrib

# Start and enable PostgreSQL
sudo systemctl start postgresql
sudo systemctl enable postgresql

# Create database and user
sudo -u postgres psql -c "CREATE DATABASE network_inventory;"
sudo -u postgres psql -c "CREATE USER network_user WITH PASSWORD 'network_password';"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE network_inventory TO network_user;"
sudo -u postgres psql -c "ALTER USER network_user CREATEDB;"
```

### Step 3: Initialize Database

```bash
# Apply database schema
sudo -u postgres psql -d network_inventory -f database/schema.sql

# Insert sample data (optional)
sudo -u postgres psql -d network_inventory -f database/sample_data.sql
```

### Step 4: Configure Backend

```bash
# Navigate to backend directory
cd backend

# Install dependencies
npm install

# Create environment file
cat > .env << EOF
DB_HOST=localhost
DB_PORT=5432
DB_NAME=network_inventory
DB_USER=network_user
DB_PASSWORD=network_password
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
PORT=5000
NODE_ENV=production
FRONTEND_URL=http://your-server-ip:3000
EOF
```

### Step 5: Configure Frontend

```bash
# Navigate to frontend directory
cd ../frontend

# Install dependencies
npm install

# Create environment file
cat > .env << EOF
REACT_APP_API_URL=http://your-server-ip:5000/api
REACT_APP_ENVIRONMENT=production
EOF

# Build for production
npm run build
```

### Step 6: Install PM2

```bash
# Install PM2 globally
sudo npm install -g pm2

# Install serve for frontend
sudo npm install -g serve
```

### Step 7: Create PM2 Ecosystem

```bash
# Create ecosystem file
cat > ecosystem.config.js << EOF
module.exports = {
  apps: [
    {
      name: 'network-inventory-backend',
      cwd: './backend',
      script: 'server.js',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 5000
      }
    },
    {
      name: 'network-inventory-frontend',
      cwd: './frontend',
      script: 'serve',
      args: '-s build -l 3000',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 3000
      }
    }
  ]
};
EOF
```

### Step 8: Start Services

```bash
# Start applications with PM2
pm2 start ecosystem.config.js

# Save PM2 configuration
pm2 save

# Setup PM2 to start on boot
pm2 startup
```

## 🔒 Security Configuration

### Firewall Setup

```bash
# Install UFW if not installed
sudo apt install -y ufw

# Configure firewall rules
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow ssh
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 3000/tcp
sudo ufw allow 5000/tcp

# Enable firewall
sudo ufw enable
```

### SSL/TLS Configuration (Optional)

```bash
# Install Certbot
sudo apt install -y certbot python3-certbot-nginx

# Obtain SSL certificate
sudo certbot --nginx -d your-domain.com

# Auto-renewal
sudo crontab -e
# Add: 0 12 * * * /usr/bin/certbot renew --quiet
```

## 🌐 Nginx Configuration (Optional)

### Install Nginx

```bash
sudo apt install -y nginx
```

### Create Nginx Configuration

```bash
# Create site configuration
sudo tee /etc/nginx/sites-available/network-inventory << EOF
server {
    listen 80;
    server_name your-domain.com;

    # Frontend
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }

    # Backend API
    location /api {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }
}
EOF

# Enable site
sudo ln -sf /etc/nginx/sites-available/network-inventory /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default

# Test and restart Nginx
sudo nginx -t
sudo systemctl restart nginx
```

## 🔧 Systemd Services

### Create Backend Service

```bash
sudo tee /etc/systemd/system/network-inventory-backend.service << EOF
[Unit]
Description=Network Inventory Backend
After=network.target postgresql.service

[Service]
Type=forking
User=$USER
WorkingDirectory=/path/to/your/app/backend
ExecStart=/usr/bin/pm2 start ecosystem.config.js --only network-inventory-backend
ExecStop=/usr/bin/pm2 stop ecosystem.config.js --only network-inventory-backend
ExecReload=/usr/bin/pm2 reload ecosystem.config.js --only network-inventory-backend
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
```

### Create Frontend Service

```bash
sudo tee /etc/systemd/system/network-inventory-frontend.service << EOF
[Unit]
Description=Network Inventory Frontend
After=network.target

[Service]
Type=forking
User=$USER
WorkingDirectory=/path/to/your/app/frontend
ExecStart=/usr/bin/pm2 start ecosystem.config.js --only network-inventory-frontend
ExecStop=/usr/bin/pm2 stop ecosystem.config.js --only network-inventory-frontend
ExecReload=/usr/bin/pm2 reload ecosystem.config.js --only network-inventory-frontend
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
```

### Enable Services

```bash
# Reload systemd
sudo systemctl daemon-reload

# Enable services
sudo systemctl enable network-inventory-backend
sudo systemctl enable network-inventory-frontend

# Start services
sudo systemctl start network-inventory-backend
sudo systemctl start network-inventory-frontend
```

## 📊 Monitoring and Logs

### Service Status

```bash
# Check service status
sudo systemctl status network-inventory-backend
sudo systemctl status network-inventory-frontend

# Check PM2 status
pm2 status
pm2 logs
```

### Log Management

```bash
# View systemd logs
sudo journalctl -u network-inventory-backend -f
sudo journalctl -u network-inventory-frontend -f

# View PM2 logs
pm2 logs network-inventory-backend
pm2 logs network-inventory-frontend
```

### Performance Monitoring

```bash
# Monitor system resources
htop
iotop
nethogs

# Monitor database
sudo -u postgres psql -d network_inventory -c "SELECT * FROM pg_stat_activity;"
```

## 🔄 Backup and Recovery

### Database Backup

```bash
# Create backup script
cat > backup.sh << 'EOF'
#!/bin/bash
BACKUP_DIR="/opt/backups"
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="network_inventory_backup_$DATE.sql"

mkdir -p $BACKUP_DIR
sudo -u postgres pg_dump network_inventory > $BACKUP_DIR/$BACKUP_FILE

# Keep only last 7 days of backups
find $BACKUP_DIR -name "network_inventory_backup_*.sql" -mtime +7 -delete

echo "Backup created: $BACKUP_DIR/$BACKUP_FILE"
EOF

chmod +x backup.sh

# Add to crontab for daily backups
(crontab -l 2>/dev/null; echo "0 2 * * * /path/to/backup.sh") | crontab -
```

### Application Backup

```bash
# Backup application files
tar -czf network-inventory-backup-$(date +%Y%m%d).tar.gz \
  --exclude=node_modules \
  --exclude=.git \
  /path/to/your/app
```

### Recovery Procedures

```bash
# Restore database
sudo -u postgres psql network_inventory < backup_file.sql

# Restore application
tar -xzf network-inventory-backup-YYYYMMDD.tar.gz -C /path/to/restore

# Restart services
sudo systemctl restart network-inventory-backend
sudo systemctl restart network-inventory-frontend
```

## 🔍 Troubleshooting

### Common Issues

#### Service Won't Start
```bash
# Check logs
sudo journalctl -u network-inventory-backend -f
sudo journalctl -u network-inventory-frontend -f

# Check PM2 status
pm2 status
pm2 logs

# Check port availability
sudo netstat -tlnp | grep -E ':(3000|5000)'
```

#### Database Connection Issues
```bash
# Check PostgreSQL status
sudo systemctl status postgresql

# Test database connection
sudo -u postgres psql -d network_inventory -c "SELECT 1;"

# Check PostgreSQL logs
sudo tail -f /var/log/postgresql/postgresql-*.log
```

#### Frontend Build Issues
```bash
# Clear and reinstall dependencies
cd frontend
rm -rf node_modules package-lock.json
npm install
npm run build

# Check for errors
npm run build 2>&1 | tee build.log
```

#### Memory Issues
```bash
# Check memory usage
free -h
ps aux --sort=-%mem | head

# Restart services if needed
sudo systemctl restart network-inventory-backend
sudo systemctl restart network-inventory-frontend
```

### Performance Optimization

#### Database Optimization
```bash
# Analyze database performance
sudo -u postgres psql -d network_inventory -c "ANALYZE;"

# Check slow queries
sudo -u postgres psql -d network_inventory -c "SELECT * FROM pg_stat_statements ORDER BY mean_time DESC LIMIT 10;"
```

#### Application Optimization
```bash
# Enable PM2 clustering
pm2 start ecosystem.config.js -i max

# Monitor application performance
pm2 monit
```

## 🔐 Security Hardening

### Update JWT Secret
```bash
# Generate secure JWT secret
openssl rand -base64 32

# Update in backend .env file
sed -i 's/JWT_SECRET=.*/JWT_SECRET=your-new-secret/' backend/.env
```

### Database Security
```bash
# Restrict PostgreSQL access
sudo nano /etc/postgresql/*/main/pg_hba.conf
# Add: host network_inventory network_user 127.0.0.1/32 md5

# Restart PostgreSQL
sudo systemctl restart postgresql
```

### Firewall Rules
```bash
# Restrict access to specific IPs
sudo ufw allow from 192.168.1.0/24 to any port 3000
sudo ufw allow from 192.168.1.0/24 to any port 5000
```

## 📈 Scaling Considerations

### Load Balancing
```bash
# Install HAProxy
sudo apt install -y haproxy

# Configure load balancer
sudo nano /etc/haproxy/haproxy.cfg
```

### Database Scaling
```bash
# Consider PostgreSQL replication
# Set up read replicas for heavy read workloads
```

### Application Scaling
```bash
# Use PM2 clustering
pm2 start ecosystem.config.js -i max

# Consider containerization with Docker
```

## ✅ Post-Deployment Checklist

- [ ] All services are running
- [ ] Database is accessible
- [ ] Frontend is accessible
- [ ] API endpoints are responding
- [ ] Authentication is working
- [ ] QR code generation works
- [ ] File uploads work (if applicable)
- [ ] Logs are being generated
- [ ] Backups are configured
- [ ] Monitoring is set up
- [ ] SSL certificate is installed (if using domain)
- [ ] Firewall is configured
- [ ] Security updates are enabled

## 🆘 Support

For deployment issues:
1. Check the troubleshooting section
2. Review logs for specific errors
3. Verify all prerequisites are met
4. Test each component individually
5. Consider rolling back to a working state

---

**Network Inventory Management System** - Production-ready deployment guide for Ubuntu Server. 