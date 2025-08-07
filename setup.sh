#!/bin/bash

# Network Inventory Management System Setup Script
# This script sets up the complete application on Ubuntu Server

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if running as root
if [[ $EUID -eq 0 ]]; then
   print_error "This script should not be run as root"
   exit 1
fi

print_status "Starting Network Inventory Management System setup..."

# Update system packages
print_status "Updating system packages..."
sudo apt update && sudo apt upgrade -y

# Install required system packages
print_status "Installing required system packages..."
sudo apt install -y curl wget git unzip software-properties-common apt-transport-https ca-certificates gnupg lsb-release

# Install Node.js (v18.x)
print_status "Installing Node.js..."
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Verify Node.js installation
NODE_VERSION=$(node --version)
NPM_VERSION=$(npm --version)
print_success "Node.js $NODE_VERSION and npm $NPM_VERSION installed"

# Install PostgreSQL
print_status "Installing PostgreSQL..."
sudo apt install -y postgresql postgresql-contrib

# Start and enable PostgreSQL
sudo systemctl start postgresql
sudo systemctl enable postgresql

# Create database and user
print_status "Setting up PostgreSQL database..."
sudo -u postgres psql -c "CREATE DATABASE network_inventory;"
sudo -u postgres psql -c "CREATE USER network_user WITH PASSWORD 'network_password';"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE network_inventory TO network_user;"
sudo -u postgres psql -c "ALTER USER network_user CREATEDB;"

print_success "PostgreSQL database setup completed"

# Install PM2 for process management
print_status "Installing PM2..."
sudo npm install -g pm2

# Create application directory
APP_DIR="/opt/network-inventory"
print_status "Creating application directory at $APP_DIR..."
sudo mkdir -p $APP_DIR
sudo chown $USER:$USER $APP_DIR

# Copy application files
print_status "Copying application files..."
cp -r backend $APP_DIR/
cp -r frontend $APP_DIR/
cp -r database $APP_DIR/

# Install backend dependencies
print_status "Installing backend dependencies..."
cd $APP_DIR/backend
npm install

# Install frontend dependencies
print_status "Installing frontend dependencies..."
cd $APP_DIR/frontend
npm install

# Build frontend
print_status "Building frontend application..."
npm run build

# Create environment files
print_status "Creating environment configuration..."

# Backend .env file
cat > $APP_DIR/backend/.env << EOF
# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=network_inventory
DB_USER=network_user
DB_PASSWORD=network_password

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production

# Server Configuration
PORT=5000
NODE_ENV=production
FRONTEND_URL=http://localhost:3000

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
EOF

# Frontend .env file
cat > $APP_DIR/frontend/.env << EOF
REACT_APP_API_URL=http://localhost:5000/api
REACT_APP_ENVIRONMENT=production
EOF

# Create PM2 ecosystem file
cat > $APP_DIR/ecosystem.config.js << EOF
module.exports = {
  apps: [
    {
      name: 'network-inventory-backend',
      cwd: '$APP_DIR/backend',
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
      cwd: '$APP_DIR/frontend',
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

# Install serve for frontend
cd $APP_DIR/frontend
npm install -g serve

# Initialize database
print_status "Initializing database schema..."
cd $APP_DIR/database
sudo -u postgres psql -d network_inventory -f schema.sql

# Create sample data
print_status "Creating sample data..."
cat > $APP_DIR/database/sample_data.sql << EOF
-- Insert sample users
INSERT INTO users (username, email, password_hash, first_name, last_name, role_id, is_active)
SELECT 
    'admin',
    'admin@network.com',
    '\$2a\$12\$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4J/8JZQKqC', -- admin123
    'Admin',
    'User',
    (SELECT id FROM roles WHERE name = 'admin'),
    true
WHERE NOT EXISTS (SELECT 1 FROM users WHERE username = 'admin');

INSERT INTO users (username, email, password_hash, first_name, last_name, role_id, is_active)
SELECT 
    'engineer',
    'engineer@network.com',
    '\$2a\$12\$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4J/8JZQKqC', -- engineer123
    'Network',
    'Engineer',
    (SELECT id FROM roles WHERE name = 'engineer'),
    true
WHERE NOT EXISTS (SELECT 1 FROM users WHERE username = 'engineer');

INSERT INTO users (username, email, password_hash, first_name, last_name, role_id, is_active)
SELECT 
    'viewer',
    'viewer@network.com',
    '\$2a\$12\$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4J/8JZQKqC', -- viewer123
    'View',
    'Only',
    (SELECT id FROM roles WHERE name = 'viewer'),
    true
WHERE NOT EXISTS (SELECT 1 FROM users WHERE username = 'viewer');

-- Insert sample devices
INSERT INTO devices (device_type_id, brand, model, serial_number, mac_address, ip_address, location_id, status, notes, firmware_version, purchase_date, warranty_expiry, created_by)
SELECT 
    (SELECT id FROM device_types WHERE name = 'Router'),
    'Cisco',
    'ISR 4321',
    'CISCO4321-001',
    '00:1B:63:84:45:E6',
    '192.168.1.1',
    (SELECT id FROM locations WHERE name = 'Main Data Center'),
    'active',
    'Core router for main network',
    '16.9.4',
    '2023-01-15',
    '2026-01-15',
    (SELECT id FROM users WHERE username = 'admin')
WHERE NOT EXISTS (SELECT 1 FROM devices WHERE serial_number = 'CISCO4321-001');

INSERT INTO devices (device_type_id, brand, model, serial_number, mac_address, ip_address, location_id, status, notes, firmware_version, purchase_date, warranty_expiry, created_by)
SELECT 
    (SELECT id FROM device_types WHERE name = 'Switch'),
    'HP',
    'ProCurve 2920',
    'HP2920-002',
    '00:1B:63:84:45:E7',
    '192.168.1.2',
    (SELECT id FROM locations WHERE name = 'Main Data Center'),
    'active',
    'Access layer switch',
    'WB.15.16.0007',
    '2023-02-20',
    '2026-02-20',
    (SELECT id FROM users WHERE username = 'admin')
WHERE NOT EXISTS (SELECT 1 FROM devices WHERE serial_number = 'HP2920-002');

INSERT INTO devices (device_type_id, brand, model, serial_number, mac_address, ip_address, location_id, status, notes, firmware_version, purchase_date, warranty_expiry, created_by)
SELECT 
    (SELECT id FROM device_types WHERE name = 'Access Point'),
    'Ubiquiti',
    'UniFi AP-AC-Pro',
    'UBNT-AP-003',
    '00:1B:63:84:45:E8',
    '192.168.1.3',
    (SELECT id FROM locations WHERE name = 'Branch Office A'),
    'active',
    'WiFi access point for office',
    '4.3.20.11298',
    '2023-03-10',
    '2026-03-10',
    (SELECT id FROM users WHERE username = 'engineer')
WHERE NOT EXISTS (SELECT 1 FROM devices WHERE serial_number = 'UBNT-AP-003');
EOF

sudo -u postgres psql -d network_inventory -f $APP_DIR/database/sample_data.sql

# Create systemd service files
print_status "Creating systemd services..."

# Backend service
sudo tee /etc/systemd/system/network-inventory-backend.service > /dev/null << EOF
[Unit]
Description=Network Inventory Backend
After=network.target postgresql.service

[Service]
Type=forking
User=$USER
WorkingDirectory=$APP_DIR/backend
ExecStart=/usr/bin/pm2 start ecosystem.config.js --only network-inventory-backend
ExecStop=/usr/bin/pm2 stop ecosystem.config.js --only network-inventory-backend
ExecReload=/usr/bin/pm2 reload ecosystem.config.js --only network-inventory-backend
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

# Frontend service
sudo tee /etc/systemd/system/network-inventory-frontend.service > /dev/null << EOF
[Unit]
Description=Network Inventory Frontend
After=network.target

[Service]
Type=forking
User=$USER
WorkingDirectory=$APP_DIR/frontend
ExecStart=/usr/bin/pm2 start ecosystem.config.js --only network-inventory-frontend
ExecStop=/usr/bin/pm2 stop ecosystem.config.js --only network-inventory-frontend
ExecReload=/usr/bin/pm2 reload ecosystem.config.js --only network-inventory-frontend
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

# Reload systemd and enable services
sudo systemctl daemon-reload
sudo systemctl enable network-inventory-backend
sudo systemctl enable network-inventory-frontend

# Start services
print_status "Starting services..."
sudo systemctl start network-inventory-backend
sudo systemctl start network-inventory-frontend

# Configure firewall
print_status "Configuring firewall..."
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 3000/tcp
sudo ufw allow 5000/tcp
sudo ufw --force enable

# Create nginx configuration (optional)
print_status "Creating nginx configuration..."
sudo apt install -y nginx

sudo tee /etc/nginx/sites-available/network-inventory << EOF
server {
    listen 80;
    server_name _;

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

sudo ln -sf /etc/nginx/sites-available/network-inventory /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl restart nginx

# Create maintenance script
cat > $APP_DIR/maintenance.sh << 'EOF'
#!/bin/bash

# Network Inventory Maintenance Script

APP_DIR="/opt/network-inventory"

case "$1" in
    start)
        echo "Starting Network Inventory services..."
        sudo systemctl start network-inventory-backend
        sudo systemctl start network-inventory-frontend
        ;;
    stop)
        echo "Stopping Network Inventory services..."
        sudo systemctl stop network-inventory-backend
        sudo systemctl stop network-inventory-frontend
        ;;
    restart)
        echo "Restarting Network Inventory services..."
        sudo systemctl restart network-inventory-backend
        sudo systemctl restart network-inventory-frontend
        ;;
    status)
        echo "Network Inventory services status:"
        sudo systemctl status network-inventory-backend --no-pager
        echo ""
        sudo systemctl status network-inventory-frontend --no-pager
        ;;
    logs)
        echo "Showing recent logs..."
        sudo journalctl -u network-inventory-backend -f
        ;;
    backup)
        echo "Creating database backup..."
        sudo -u postgres pg_dump network_inventory > backup_$(date +%Y%m%d_%H%M%S).sql
        echo "Backup created: backup_$(date +%Y%m%d_%H%M%S).sql"
        ;;
    update)
        echo "Updating application..."
        cd $APP_DIR
        git pull
        cd backend && npm install
        cd ../frontend && npm install && npm run build
        sudo systemctl restart network-inventory-backend
        sudo systemctl restart network-inventory-frontend
        echo "Update completed"
        ;;
    *)
        echo "Usage: $0 {start|stop|restart|status|logs|backup|update}"
        exit 1
        ;;
esac
EOF

chmod +x $APP_DIR/maintenance.sh

# Final status check
print_status "Performing final status check..."
sleep 5

if sudo systemctl is-active --quiet network-inventory-backend && sudo systemctl is-active --quiet network-inventory-frontend; then
    print_success "All services are running successfully!"
else
    print_error "Some services failed to start. Check logs with: sudo journalctl -u network-inventory-*"
fi

# Display access information
print_success "Setup completed successfully!"
echo ""
echo "=== Network Inventory Management System ==="
echo ""
echo "Access URLs:"
echo "  Frontend: http://$(hostname -I | awk '{print $1}'):3000"
echo "  Backend API: http://$(hostname -I | awk '{print $1}'):5000"
echo "  Nginx (if configured): http://$(hostname -I | awk '{print $1}')"
echo ""
echo "Default login credentials:"
echo "  Admin: admin / admin123"
echo "  Engineer: engineer / engineer123"
echo "  Viewer: viewer / viewer123"
echo ""
echo "Maintenance commands:"
echo "  Start services: $APP_DIR/maintenance.sh start"
echo "  Stop services: $APP_DIR/maintenance.sh stop"
echo "  Restart services: $APP_DIR/maintenance.sh restart"
echo "  Check status: $APP_DIR/maintenance.sh status"
echo "  View logs: $APP_DIR/maintenance.sh logs"
echo "  Backup database: $APP_DIR/maintenance.sh backup"
echo "  Update application: $APP_DIR/maintenance.sh update"
echo ""
echo "Database connection:"
echo "  Host: localhost"
echo "  Port: 5432"
echo "  Database: network_inventory"
echo "  User: network_user"
echo "  Password: network_password"
echo ""
print_success "Installation completed! The application is now ready to use." 