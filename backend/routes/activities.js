const express = require('express');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { query: dbQuery, getRows } = require('../config/database');

const router = express.Router();

// Get activities with filtering and pagination
router.get('/', authenticateToken, requirePermission('devices', 'read'), async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      deviceId,
      userId,
      activityType,
      startDate,
      endDate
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
      }
    });
  } catch (error) {
    console.error('Get activities error:', error);
    res.status(500).json({
      error: 'Failed to fetch activities',
      message: 'An error occurred while fetching activities'
    });
  }
});

// Get activities for a specific device
router.get('/device/:deviceId', authenticateToken, requirePermission('devices', 'read'), async (req, res) => {
  try {
    const { deviceId } = req.params;
    const { page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    // Get total count for this device
    const countResult = await dbQuery(
      'SELECT COUNT(*) as total FROM activities WHERE device_id = $1',
      [deviceId]
    );
    const total = parseInt(countResult.rows[0].total);

    // Get activities for this device
    const activities = await getRows(`
      SELECT 
        a.id, a.activity_type, a.description, a.old_values, a.new_values, a.created_at,
        u.first_name || ' ' || u.last_name as user_name,
        u.username as user_username
      FROM activities a
      JOIN users u ON a.user_id = u.id
      WHERE a.device_id = $1
      ORDER BY a.created_at DESC
      LIMIT $2 OFFSET $3
    `, [deviceId, limit, offset]);

    res.json({
      activities,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get device activities error:', error);
    res.status(500).json({
      error: 'Failed to fetch device activities',
      message: 'An error occurred while fetching device activities'
    });
  }
});

// Get activity types for filtering
router.get('/types', authenticateToken, async (req, res) => {
  try {
    const activityTypes = await getRows(`
      SELECT DISTINCT activity_type 
      FROM activities 
      ORDER BY activity_type
    `);

    res.json({
      activityTypes: activityTypes.map(row => row.activity_type)
    });
  } catch (error) {
    console.error('Get activity types error:', error);
    res.status(500).json({
      error: 'Failed to fetch activity types',
      message: 'An error occurred while fetching activity types'
    });
  }
});

module.exports = router; 