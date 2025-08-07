const express = require('express');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { query: dbQuery, getRow, getRows } = require('../config/database');

const router = express.Router();

// Get dashboard overview statistics
router.get('/dashboard', authenticateToken, requirePermission('reports', 'view'), async (req, res) => {
  try {
    // Device statistics
    const deviceStats = await getRow(`
      SELECT 
        COUNT(*) as total_devices,
        COUNT(CASE WHEN status = 'active' THEN 1 END) as active_devices,
        COUNT(CASE WHEN status = 'inactive' THEN 1 END) as inactive_devices,
        COUNT(CASE WHEN status = 'maintenance' THEN 1 END) as maintenance_devices,
        COUNT(CASE WHEN status = 'retired' THEN 1 END) as retired_devices
      FROM devices
    `);

    // Device type distribution
    const deviceTypeStats = await getRows(`
      SELECT 
        dt.name as device_type,
        COUNT(d.id) as count
      FROM device_types dt
      LEFT JOIN devices d ON dt.id = d.device_type_id
      GROUP BY dt.id, dt.name
      ORDER BY count DESC
    `);

    // Location distribution
    const locationStats = await getRows(`
      SELECT 
        l.name as location,
        COUNT(d.id) as count
      FROM locations l
      LEFT JOIN devices d ON l.id = d.location_id
      GROUP BY l.id, l.name
      ORDER BY count DESC
    `);

    // Recent activities
    const recentActivities = await getRows(`
      SELECT 
        a.activity_type, a.description, a.created_at,
        d.brand, d.model,
        u.first_name || ' ' || u.last_name as user_name
      FROM activities a
      JOIN devices d ON a.device_id = d.id
      JOIN users u ON a.user_id = u.id
      ORDER BY a.created_at DESC
      LIMIT 10
    `);

    // Warranty expiry alerts (devices expiring in next 30 days)
    const warrantyAlerts = await getRows(`
      SELECT 
        brand, model, serial_number, warranty_expiry,
        l.name as location
      FROM devices
      LEFT JOIN locations l ON devices.location_id = l.id
      WHERE warranty_expiry IS NOT NULL 
        AND warranty_expiry BETWEEN CURRENT_DATE AND (CURRENT_DATE + INTERVAL '30 days')
      ORDER BY warranty_expiry ASC
    `);

    res.json({
      deviceStats,
      deviceTypeStats,
      locationStats,
      recentActivities,
      warrantyAlerts
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({
      error: 'Failed to fetch dashboard statistics',
      message: 'An error occurred while fetching dashboard statistics'
    });
  }
});

// Get device inventory report
router.get('/inventory', authenticateToken, requirePermission('reports', 'view'), async (req, res) => {
  try {
    const {
      deviceType,
      status,
      location,
      brand,
      startDate,
      endDate
    } = req.query;

    let whereConditions = [];
    let params = [];
    let paramCount = 0;

    // Build filter conditions
    if (deviceType) {
      paramCount++;
      whereConditions.push(`dt.name = $${paramCount}`);
      params.push(deviceType);
    }

    if (status) {
      paramCount++;
      whereConditions.push(`d.status = $${paramCount}`);
      params.push(status);
    }

    if (location) {
      paramCount++;
      whereConditions.push(`l.name ILIKE $${paramCount}`);
      params.push(`%${location}%`);
    }

    if (brand) {
      paramCount++;
      whereConditions.push(`d.brand ILIKE $${paramCount}`);
      params.push(`%${brand}%`);
    }

    if (startDate) {
      paramCount++;
      whereConditions.push(`d.created_at >= $${paramCount}`);
      params.push(startDate);
    }

    if (endDate) {
      paramCount++;
      whereConditions.push(`d.created_at <= $${paramCount}`);
      params.push(endDate);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    const devices = await getRows(`
      SELECT 
        d.id, d.brand, d.model, d.serial_number, d.mac_address, d.ip_address,
        d.status, d.notes, d.firmware_version, d.purchase_date, d.warranty_expiry,
        d.created_at, d.updated_at,
        dt.name as device_type,
        l.name as location_name,
        u.first_name || ' ' || u.last_name as assigned_to_name,
        creator.first_name || ' ' || creator.last_name as created_by_name
      FROM devices d
      JOIN device_types dt ON d.device_type_id = dt.id
      LEFT JOIN locations l ON d.location_id = l.id
      LEFT JOIN users u ON d.assigned_to = u.id
      JOIN users creator ON d.created_by = creator.id
      ${whereClause}
      ORDER BY d.created_at DESC
    `, params);

    res.json({
      devices,
      filters: {
        deviceType,
        status,
        location,
        brand,
        startDate,
        endDate
      }
    });
  } catch (error) {
    console.error('Inventory report error:', error);
    res.status(500).json({
      error: 'Failed to generate inventory report',
      message: 'An error occurred while generating inventory report'
    });
  }
});

// Get activity report
router.get('/activities', authenticateToken, requirePermission('reports', 'view'), async (req, res) => {
  try {
    const {
      deviceId,
      userId,
      activityType,
      startDate,
      endDate,
      page = 1,
      limit = 50
    } = req.query;

    const offset = (page - 1) * limit;
    let whereConditions = [];
    let params = [];
    let paramCount = 0;

    // Build filter conditions
    if (deviceId) {
      paramCount++;
      whereConditions.push(`a.device_id = $${paramCount}`);
      params.push(deviceId);
    }

    if (userId) {
      paramCount++;
      whereConditions.push(`a.user_id = $${paramCount}`);
      params.push(userId);
    }

    if (activityType) {
      paramCount++;
      whereConditions.push(`a.activity_type = $${paramCount}`);
      params.push(activityType);
    }

    if (startDate) {
      paramCount++;
      whereConditions.push(`a.created_at >= $${paramCount}`);
      params.push(startDate);
    }

    if (endDate) {
      paramCount++;
      whereConditions.push(`a.created_at <= $${paramCount}`);
      params.push(endDate);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    // Get total count
    const countQuery = `
      SELECT COUNT(*) as total
      FROM activities a
      ${whereClause}
    `;
    const countResult = await dbQuery(countQuery, params);
    const total = parseInt(countResult.rows[0].total);

    // Get activities with pagination
    const activitiesQuery = `
      SELECT 
        a.id, a.activity_type, a.description, a.old_values, a.new_values, a.created_at,
        d.brand, d.model, d.serial_number,
        u.first_name || ' ' || u.last_name as user_name,
        u.username as user_username
      FROM activities a
      JOIN devices d ON a.device_id = d.id
      JOIN users u ON a.user_id = u.id
      ${whereClause}
      ORDER BY a.created_at DESC
      LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}
    `;
    
    params.push(limit, offset);
    const activitiesResult = await dbQuery(activitiesQuery, params);

    res.json({
      activities: activitiesResult.rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      },
      filters: {
        deviceId,
        userId,
        activityType,
        startDate,
        endDate
      }
    });
  } catch (error) {
    console.error('Activity report error:', error);
    res.status(500).json({
      error: 'Failed to generate activity report',
      message: 'An error occurred while generating activity report'
    });
  }
});

// Get device type distribution report
router.get('/device-types', authenticateToken, requirePermission('reports', 'view'), async (req, res) => {
  try {
    const deviceTypeStats = await getRows(`
      SELECT 
        dt.name as device_type,
        dt.description,
        COUNT(d.id) as total_count,
        COUNT(CASE WHEN d.status = 'active' THEN 1 END) as active_count,
        COUNT(CASE WHEN d.status = 'inactive' THEN 1 END) as inactive_count,
        COUNT(CASE WHEN d.status = 'maintenance' THEN 1 END) as maintenance_count,
        COUNT(CASE WHEN d.status = 'retired' THEN 1 END) as retired_count
      FROM device_types dt
      LEFT JOIN devices d ON dt.id = d.device_type_id
      GROUP BY dt.id, dt.name, dt.description
      ORDER BY total_count DESC
    `);

    res.json({
      deviceTypeStats
    });
  } catch (error) {
    console.error('Device type report error:', error);
    res.status(500).json({
      error: 'Failed to generate device type report',
      message: 'An error occurred while generating device type report'
    });
  }
});

// Get location distribution report
router.get('/locations', authenticateToken, requirePermission('reports', 'view'), async (req, res) => {
  try {
    const locationStats = await getRows(`
      SELECT 
        l.name as location,
        l.description,
        COUNT(d.id) as total_count,
        COUNT(CASE WHEN d.status = 'active' THEN 1 END) as active_count,
        COUNT(CASE WHEN d.status = 'inactive' THEN 1 END) as inactive_count,
        COUNT(CASE WHEN d.status = 'maintenance' THEN 1 END) as maintenance_count,
        COUNT(CASE WHEN d.status = 'retired' THEN 1 END) as retired_count
      FROM locations l
      LEFT JOIN devices d ON l.id = d.location_id
      GROUP BY l.id, l.name, l.description
      ORDER BY total_count DESC
    `);

    res.json({
      locationStats
    });
  } catch (error) {
    console.error('Location report error:', error);
    res.status(500).json({
      error: 'Failed to generate location report',
      message: 'An error occurred while generating location report'
    });
  }
});

// Get warranty expiry report
router.get('/warranty', authenticateToken, requirePermission('reports', 'view'), async (req, res) => {
  try {
    const { days = 30 } = req.query;

    const warrantyReport = await getRows(`
      SELECT 
        d.brand, d.model, d.serial_number, d.warranty_expiry,
        l.name as location,
        u.first_name || ' ' || u.last_name as assigned_to_name,
        CASE 
          WHEN d.warranty_expiry < CURRENT_DATE THEN 'Expired'
          WHEN d.warranty_expiry <= (CURRENT_DATE + INTERVAL '${days} days') THEN 'Expiring Soon'
          ELSE 'Valid'
        END as status
      FROM devices d
      LEFT JOIN locations l ON d.location_id = l.id
      LEFT JOIN users u ON d.assigned_to = u.id
      WHERE d.warranty_expiry IS NOT NULL
      ORDER BY d.warranty_expiry ASC
    `);

    const summary = await getRow(`
      SELECT 
        COUNT(CASE WHEN warranty_expiry < CURRENT_DATE THEN 1 END) as expired_count,
        COUNT(CASE WHEN warranty_expiry <= (CURRENT_DATE + INTERVAL '${days} days') AND warranty_expiry >= CURRENT_DATE THEN 1 END) as expiring_soon_count,
        COUNT(CASE WHEN warranty_expiry > (CURRENT_DATE + INTERVAL '${days} days') THEN 1 END) as valid_count
      FROM devices
      WHERE warranty_expiry IS NOT NULL
    `);

    res.json({
      warrantyReport,
      summary,
      days: parseInt(days)
    });
  } catch (error) {
    console.error('Warranty report error:', error);
    res.status(500).json({
      error: 'Failed to generate warranty report',
      message: 'An error occurred while generating warranty report'
    });
  }
});

// Get user activity report
router.get('/user-activity', authenticateToken, requirePermission('reports', 'view'), async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    let whereConditions = [];
    let params = [];

    if (startDate) {
      whereConditions.push('a.created_at >= $1');
      params.push(startDate);
    }

    if (endDate) {
      whereConditions.push(`a.created_at <= $${params.length + 1}`);
      params.push(endDate);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    const userActivity = await getRows(`
      SELECT 
        u.username,
        u.first_name || ' ' || u.last_name as user_name,
        COUNT(a.id) as activity_count,
        COUNT(DISTINCT a.device_id) as devices_affected,
        MAX(a.created_at) as last_activity
      FROM users u
      LEFT JOIN activities a ON u.id = a.user_id
      ${whereClause}
      GROUP BY u.id, u.username, u.first_name, u.last_name
      ORDER BY activity_count DESC
    `, params);

    res.json({
      userActivity,
      filters: {
        startDate,
        endDate
      }
    });
  } catch (error) {
    console.error('User activity report error:', error);
    res.status(500).json({
      error: 'Failed to generate user activity report',
      message: 'An error occurred while generating user activity report'
    });
  }
});

module.exports = router; 