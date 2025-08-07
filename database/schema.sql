-- Network Inventory Management System Database Schema
-- PostgreSQL Database Schema

-- Create database (run this separately)
-- CREATE DATABASE network_inventory;

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table for authentication and RBAC
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    role_id UUID NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Roles table for RBAC
CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    permissions JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Device types table
CREATE TABLE device_types (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    icon VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Locations table
CREATE TABLE locations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    parent_location_id UUID REFERENCES locations(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Devices table (main inventory table)
CREATE TABLE devices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    device_type_id UUID NOT NULL REFERENCES device_types(id),
    brand VARCHAR(100) NOT NULL,
    model VARCHAR(100) NOT NULL,
    serial_number VARCHAR(100) UNIQUE,
    mac_address VARCHAR(17),
    ip_address INET,
    location_id UUID REFERENCES locations(id),
    status VARCHAR(50) DEFAULT 'active',
    notes TEXT,
    firmware_version VARCHAR(100),
    purchase_date DATE,
    warranty_expiry DATE,
    assigned_to UUID REFERENCES users(id),
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Activity log table for tracking changes
CREATE TABLE activities (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    device_id UUID NOT NULL REFERENCES devices(id),
    user_id UUID NOT NULL REFERENCES users(id),
    activity_type VARCHAR(100) NOT NULL,
    description TEXT NOT NULL,
    old_values JSONB,
    new_values JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- QR codes table for device QR codes
CREATE TABLE qr_codes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    device_id UUID NOT NULL REFERENCES devices(id),
    qr_data TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Insert default roles
INSERT INTO roles (name, description, permissions) VALUES
('admin', 'Administrator with full access', '{"devices": ["create", "read", "update", "delete"], "users": ["create", "read", "update", "delete"], "reports": ["view"], "settings": ["manage"]}'),
('engineer', 'Network Engineer with device management access', '{"devices": ["create", "read", "update"], "users": ["read"], "reports": ["view"]}'),
('viewer', 'View-only access to devices and reports', '{"devices": ["read"], "reports": ["view"]}');

-- Insert default device types
INSERT INTO device_types (name, description, icon) VALUES
('Router', 'Network router for routing traffic between networks', 'router'),
('Switch', 'Network switch for connecting devices in a LAN', 'switch'),
('Access Point', 'Wireless access point for WiFi connectivity', 'wifi'),
('Wireless LAN Controller', 'Controller for managing multiple access points', 'controller'),
('IP Phone', 'VoIP phone for voice communication', 'phone'),
('Server', 'Network server for various services', 'server'),
('Firewall', 'Network security device', 'shield'),
('Load Balancer', 'Device for distributing network traffic', 'balance'),
('Modem', 'Device for internet connectivity', 'modem'),
('Gateway', 'Network gateway device', 'gateway');

-- Insert default locations
INSERT INTO locations (name, description) VALUES
('Main Data Center', 'Primary data center location'),
('Branch Office A', 'Branch office location A'),
('Branch Office B', 'Branch office location B'),
('Remote Site 1', 'Remote site location 1'),
('Remote Site 2', 'Remote site location 2');

-- Create indexes for better performance
CREATE INDEX idx_devices_serial_number ON devices(serial_number);
CREATE INDEX idx_devices_mac_address ON devices(mac_address);
CREATE INDEX idx_devices_ip_address ON devices(ip_address);
CREATE INDEX idx_devices_location_id ON devices(location_id);
CREATE INDEX idx_devices_status ON devices(status);
CREATE INDEX idx_activities_device_id ON activities(device_id);
CREATE INDEX idx_activities_user_id ON activities(user_id);
CREATE INDEX idx_activities_created_at ON activities(created_at);
CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_email ON users(email);

-- Create trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_devices_updated_at BEFORE UPDATE ON devices
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column(); 