# Network Inventory Management System

A comprehensive full-stack web application for managing network inventory with role-based access control, QR code integration, and activity tracking. Built with Node.js, React, PostgreSQL, and featuring a modern purple-themed UI inspired by SCB branding.

## 🚀 Features

### Core Functionality
- **Device Management**: Complete CRUD operations for network devices
- **Role-Based Access Control**: Admin, Engineer, and Viewer roles with granular permissions
- **QR Code Integration**: Generate and scan QR codes for quick device identification
- **Activity Tracking**: Comprehensive audit trail for all device changes
- **Real-time Dashboard**: Analytics and statistics with interactive charts
- **Responsive Design**: Mobile-friendly interface for field operations

### Device Types Supported
- Routers, Switches, Access Points
- Wireless LAN Controllers, IP Phones
- Servers, Firewalls, Load Balancers
- Modems, Gateways, and more

### Advanced Features
- **Search & Filtering**: Advanced search with multiple criteria
- **Bulk Operations**: Generate QR codes for multiple devices
- **Warranty Tracking**: Automatic alerts for expiring warranties
- **Location Management**: Hierarchical location structure
- **User Management**: Complete user administration (Admin only)
- **Reporting**: Comprehensive inventory and activity reports

## 🛠️ Technology Stack

### Backend
- **Node.js** with Express.js
- **PostgreSQL** database
- **JWT** authentication
- **bcryptjs** password hashing
- **QRCode** generation
- **Express Validator** for input validation

### Frontend
- **React 18** with TypeScript
- **React Router** for navigation
- **Tailwind CSS** for styling
- **Lucide React** for icons
- **Recharts** for data visualization
- **React Hook Form** for forms
- **React Hot Toast** for notifications

### Infrastructure
- **PM2** for process management
- **Nginx** for reverse proxy (optional)
- **Systemd** services for auto-start
- **Ubuntu Server** deployment ready

## 📋 Prerequisites

- Ubuntu Server 20.04+ (or any Linux distribution)
- Node.js 18.x or higher
- PostgreSQL 12+ or higher
- Git for version control

## 🚀 Quick Start

### 1. Clone the Repository
```bash
git clone <repository-url>
cd network-inventory-app
```

### 2. Run the Setup Script
```bash
chmod +x setup.sh
./setup.sh
```

The setup script will:
- Install all required dependencies
- Set up PostgreSQL database
- Configure the application
- Create systemd services
- Set up nginx (optional)
- Create sample data

### 3. Access the Application
- **Frontend**: http://your-server-ip:3000
- **Backend API**: http://your-server-ip:5000
- **Nginx** (if configured): http://your-server-ip

### 4. Login with Default Credentials
- **Admin**: `admin` / `admin123`
- **Engineer**: `engineer` / `engineer123`
- **Viewer**: `viewer` / `viewer123`

## 🔧 Manual Installation

If you prefer manual installation, follow these steps:

### 1. Install Dependencies
```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Install PostgreSQL
sudo apt install -y postgresql postgresql-contrib
```

### 2. Set Up Database
```bash
# Start PostgreSQL
sudo systemctl start postgresql
sudo systemctl enable postgresql

# Create database and user
sudo -u postgres psql -c "CREATE DATABASE network_inventory;"
sudo -u postgres psql -c "CREATE USER network_user WITH PASSWORD 'network_password';"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE network_inventory TO network_user;"

# Initialize schema
sudo -u postgres psql -d network_inventory -f database/schema.sql
```

### 3. Configure Backend
```bash
cd backend
npm install

# Create .env file
cat > .env << EOF
DB_HOST=localhost
DB_PORT=5432
DB_NAME=network_inventory
DB_USER=network_user
DB_PASSWORD=network_password
JWT_SECRET=your-super-secret-jwt-key
PORT=5000
NODE_ENV=production
EOF
```

### 4. Configure Frontend
```bash
cd frontend
npm install

# Create .env file
cat > .env << EOF
REACT_APP_API_URL=http://localhost:5000/api
EOF

# Build for production
npm run build
```

### 5. Start Services
```bash
# Install PM2
sudo npm install -g pm2

# Start backend
cd backend
pm2 start server.js --name "network-inventory-backend"

# Start frontend (using serve)
npm install -g serve
cd ../frontend
pm2 start "serve -s build -l 3000" --name "network-inventory-frontend"

# Save PM2 configuration
pm2 save
pm2 startup
```

## 🔐 Security Features

- **JWT Authentication**: Secure token-based authentication
- **Password Hashing**: bcryptjs for secure password storage
- **Role-Based Access**: Granular permissions per role
- **Input Validation**: Comprehensive input sanitization
- **Rate Limiting**: Protection against brute force attacks
- **CORS Configuration**: Secure cross-origin requests
- **Helmet.js**: Security headers for Express

## 📊 Database Schema

The application uses PostgreSQL with the following main tables:

- **users**: User accounts and authentication
- **roles**: Role definitions and permissions
- **devices**: Main inventory table
- **device_types**: Device type definitions
- **locations**: Location hierarchy
- **activities**: Audit trail for all changes
- **qr_codes**: QR code data storage

## 🔧 Configuration

### Environment Variables

#### Backend (.env)
```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=network_inventory
DB_USER=network_user
DB_PASSWORD=network_password

# JWT
JWT_SECRET=your-super-secret-jwt-key

# Server
PORT=5000
NODE_ENV=production
FRONTEND_URL=http://localhost:3000
```

#### Frontend (.env)
```env
REACT_APP_API_URL=http://localhost:5000/api
REACT_APP_ENVIRONMENT=production
```

### Database Configuration
- **Host**: localhost
- **Port**: 5432
- **Database**: network_inventory
- **User**: network_user
- **Password**: network_password

## 🛠️ Maintenance

### Service Management
```bash
# Start services
sudo systemctl start network-inventory-backend
sudo systemctl start network-inventory-frontend

# Stop services
sudo systemctl stop network-inventory-backend
sudo systemctl stop network-inventory-frontend

# Check status
sudo systemctl status network-inventory-backend
sudo systemctl status network-inventory-frontend

# View logs
sudo journalctl -u network-inventory-backend -f
sudo journalctl -u network-inventory-frontend -f
```

### Database Backup
```bash
# Create backup
sudo -u postgres pg_dump network_inventory > backup_$(date +%Y%m%d_%H%M%S).sql

# Restore backup
sudo -u postgres psql network_inventory < backup_file.sql
```

### Application Updates
```bash
# Pull latest changes
git pull

# Update dependencies
cd backend && npm install
cd ../frontend && npm install && npm run build

# Restart services
sudo systemctl restart network-inventory-backend
sudo systemctl restart network-inventory-frontend
```

## 📱 API Documentation

### Authentication Endpoints
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `GET /api/auth/profile` - Get user profile
- `PUT /api/auth/change-password` - Change password

### Device Endpoints
- `GET /api/devices` - List devices (with filtering)
- `GET /api/devices/:id` - Get device details
- `POST /api/devices` - Create device
- `PUT /api/devices/:id` - Update device
- `DELETE /api/devices/:id` - Delete device

### QR Code Endpoints
- `POST /api/qr/generate/:deviceId` - Generate QR code
- `GET /api/qr/device/:deviceId` - Get device QR code
- `POST /api/qr/scan` - Scan QR code
- `POST /api/qr/bulk-generate` - Bulk generate QR codes

### Activity Endpoints
- `GET /api/activities` - List activities
- `GET /api/activities/device/:deviceId` - Device activities
- `GET /api/activities/types` - Activity types

### Report Endpoints
- `GET /api/reports/dashboard` - Dashboard statistics
- `GET /api/reports/inventory` - Inventory report
- `GET /api/reports/activities` - Activity report
- `GET /api/reports/warranty` - Warranty report

## 🎨 UI/UX Features

### Design System
- **Purple Theme**: SCB-inspired color scheme
- **Responsive Design**: Mobile-first approach
- **Modern Components**: Clean, accessible interface
- **Interactive Charts**: Data visualization with Recharts
- **Toast Notifications**: User feedback system

### Key Components
- **Dashboard**: Overview with statistics and charts
- **Device Management**: Comprehensive device CRUD
- **QR Code Generator**: Bulk and individual QR generation
- **Activity Log**: Detailed audit trail
- **User Management**: Role-based user administration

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
```

#### Database Connection Issues
```bash
# Check PostgreSQL status
sudo systemctl status postgresql

# Test connection
sudo -u postgres psql -d network_inventory -c "SELECT 1;"
```

#### Frontend Build Issues
```bash
# Clear node_modules and reinstall
cd frontend
rm -rf node_modules package-lock.json
npm install
npm run build
```

### Performance Optimization
- **Database Indexes**: Already configured in schema
- **Connection Pooling**: Configured in database.js
- **PM2 Clustering**: Can be enabled for load balancing
- **Nginx Caching**: Configured for static assets

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Support

For support and questions:
- Create an issue in the repository
- Check the troubleshooting section
- Review the API documentation

## 🔄 Version History

- **v1.0.0**: Initial release with core functionality
- Complete device management system
- Role-based access control
- QR code integration
- Activity tracking
- Modern responsive UI

---

**Network Inventory Management System** - Streamline your network device management with a modern, secure, and user-friendly platform. 