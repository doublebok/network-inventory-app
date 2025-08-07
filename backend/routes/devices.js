const express = require('express');
const { body, validationResult, query } = require('express-validator');
const { query: dbQuery, getRow, getRows } = require('../config/database');
const { authenticateToken, requirePermission, requireEngineerOrAdmin } = require('../middleware/auth');

const router = express.Router();

// Get all devices with filtering and pagination
router.get('/', authenticateToken, requirePermission('devices', 'read'), async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search,
      deviceType,
      status,
      location,
      brand
    } = req.query;

    const offset = (page - 1) * limit;
    let whereConditions = [];
    let params = [];
    let paramCount = 0;

    // Build search conditions
    if (search) {
      paramCount++;
      whereConditions.push(`(
        d.brand ILIKE $${paramCount} OR 
        d.model ILIKE $${paramCount} OR 
        d.serial_number ILIKE $${paramCount} OR
        d.mac_address ILIKE $${paramCount} OR
        d.ip_address::text ILIKE $${paramCount}
      )`);
      params.push(`%${search}%`);
    }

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

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    // Get total count
    const countQuery = `
      SELECT COUNT(*) as total
      FROM devices d
      JOIN device_types dt ON d.device_type_id = dt.id
      JOIN locations l ON d.location_id = l.id
      ${whereClause}
    `;
    const countResult = await dbQuery(countQuery, params);
    const total = parseInt(countResult.rows[0].total);

    // Get devices with pagination
    const devicesQuery = `
      SELECT 
        d.id, d.brand, d.model, d.serial_number, d.mac_address, d.ip_address,
        d.status, d.notes, d.firmware_version, d.purchase_date, d.warranty_expiry,
        d.created_at, d.updated_at,
        dt.name as device_type, dt.icon as device_icon,
        l.name as location_name, l.id as location_id,
        u.first_name || ' ' || u.last_name as assigned_to_name,
        creator.first_name || ' ' || creator.last_name as created_by_name
      FROM devices d
      JOIN device_types dt ON d.device_type_id = dt.id
      JOIN locations l ON d.location_id = l.id
      LEFT JOIN users u ON d.assigned_to = u.id
      JOIN users creator ON d.created_by = creator.id
      ${whereClause}
      ORDER BY d.created_at DESC
      LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}
    `;
    
    params.push(limit, offset);
    const devicesResult = await dbQuery(devicesQuery, params);

    res.json({
      devices: devicesResult.rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get devices error:', error);
    res.status(500).json({
      error: 'Failed to fetch devices',
      message: 'An error occurred while fetching devices'
    });
  }
});

// Get single device by ID
router.get('/:id', authenticateToken, requirePermission('devices', 'read'), async (req, res) => {
  try {
    const { id } = req.params;

    const device = await getRow(`
      SELECT 
        d.*,
        dt.name as device_type, dt.icon as device_icon,
        l.name as location_name,
        u.first_name || ' ' || u.last_name as assigned_to_name,
        creator.first_name || ' ' || creator.last_name as created_by_name
      FROM devices d
      JOIN device_types dt ON d.device_type_id = dt.id
      JOIN locations l ON d.location_id = l.id
      LEFT JOIN users u ON d.assigned_to = u.id
      JOIN users creator ON d.created_by = creator.id
      WHERE d.id = $1
    `, [id]);

    if (!device) {
      return res.status(404).json({
        error: 'Device not found',
        message: 'Device with the specified ID does not exist'
      });
    }

    res.json({ device });
  } catch (error) {
    console.error('Get device error:', error);
    res.status(500).json({
      error: 'Failed to fetch device',
      message: 'An error occurred while fetching device'
    });
  }
});

// Create new device
router.post('/', [
  authenticateToken,
  requireEngineerOrAdmin,
  body('deviceTypeId').isUUID().withMessage('Valid device type ID is required'),
  body('brand').notEmpty().withMessage('Brand is required'),
  body('model').notEmpty().withMessage('Model is required'),
  body('serialNumber').optional().isString(),
  body('macAddress').optional().matches(/^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/).withMessage('Invalid MAC address format'),
  body('ipAddress').optional().isIP().withMessage('Invalid IP address'),
  body('locationId').optional().isUUID().withMessage('Valid location ID is required'),
  body('status').optional().isIn(['active', 'inactive', 'maintenance', 'retired']).withMessage('Invalid status'),
  body('notes').optional().isString(),
  body('firmwareVersion').optional().isString(),
  body('purchaseDate').optional().isISO8601().withMessage('Invalid date format'),
  body('warrantyExpiry').optional().isISO8601().withMessage('Invalid date format'),
  body('assignedTo').optional().isUUID().withMessage('Valid user ID is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        error: 'Validation failed',
        details: errors.array() 
      });
    }

    const {
      deviceTypeId, brand, model, serialNumber, macAddress, ipAddress,
      locationId, status = 'active', notes, firmwareVersion,
      purchaseDate, warrantyExpiry, assignedTo
    } = req.body;

    // Check if serial number already exists
    if (serialNumber) {
      const existingDevice = await getRow(
        'SELECT id FROM devices WHERE serial_number = $1',
        [serialNumber]
      );
      if (existingDevice) {
        return res.status(400).json({
          error: 'Duplicate serial number',
          message: 'A device with this serial number already exists'
        });
      }
    }

    // Create device
    const result = await dbQuery(`
      INSERT INTO devices (
        device_type_id, brand, model, serial_number, mac_address, ip_address,
        location_id, status, notes, firmware_version, purchase_date, warranty_expiry,
        assigned_to, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING id
    `, [
      deviceTypeId, brand, model, serialNumber, macAddress, ipAddress,
      locationId, status, notes, firmwareVersion, purchaseDate, warrantyExpiry,
      assignedTo, req.user.id
    ]);

    const deviceId = result.rows[0].id;

    // Log activity
    await dbQuery(`
      INSERT INTO activities (device_id, user_id, activity_type, description, new_values)
      VALUES ($1, $2, $3, $4, $5)
    `, [
      deviceId,
      req.user.id,
      'device_created',
      `Device ${brand} ${model} created`,
      JSON.stringify(req.body)
    ]);

    res.status(201).json({
      message: 'Device created successfully',
      deviceId
    });
  } catch (error) {
    console.error('Create device error:', error);
    res.status(500).json({
      error: 'Failed to create device',
      message: 'An error occurred while creating device'
    });
  }
});

// Update device
router.put('/:id', [
  authenticateToken,
  requireEngineerOrAdmin,
  body('deviceTypeId').optional().isUUID().withMessage('Valid device type ID is required'),
  body('brand').optional().notEmpty().withMessage('Brand cannot be empty'),
  body('model').optional().notEmpty().withMessage('Model cannot be empty'),
  body('serialNumber').optional().isString(),
  body('macAddress').optional().matches(/^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/).withMessage('Invalid MAC address format'),
  body('ipAddress').optional().isIP().withMessage('Invalid IP address'),
  body('locationId').optional().isUUID().withMessage('Valid location ID is required'),
  body('status').optional().isIn(['active', 'inactive', 'maintenance', 'retired']).withMessage('Invalid status'),
  body('notes').optional().isString(),
  body('firmwareVersion').optional().isString(),
  body('purchaseDate').optional().isISO8601().withMessage('Invalid date format'),
  body('warrantyExpiry').optional().isISO8601().withMessage('Invalid date format'),
  body('assignedTo').optional().isUUID().withMessage('Valid user ID is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        error: 'Validation failed',
        details: errors.array() 
      });
    }

    const { id } = req.params;

    // Get current device data
    const currentDevice = await getRow(
      'SELECT * FROM devices WHERE id = $1',
      [id]
    );

    if (!currentDevice) {
      return res.status(404).json({
        error: 'Device not found',
        message: 'Device with the specified ID does not exist'
      });
    }

    // Check if serial number already exists (if being changed)
    if (req.body.serialNumber && req.body.serialNumber !== currentDevice.serial_number) {
      const existingDevice = await getRow(
        'SELECT id FROM devices WHERE serial_number = $1 AND id != $2',
        [req.body.serialNumber, id]
      );
      if (existingDevice) {
        return res.status(400).json({
          error: 'Duplicate serial number',
          message: 'A device with this serial number already exists'
        });
      }
    }

    // Build update query dynamically
    const updateFields = [];
    const updateValues = [];
    let paramCount = 0;

    Object.keys(req.body).forEach(key => {
      if (req.body[key] !== undefined) {
        paramCount++;
        updateFields.push(`${key.replace(/([A-Z])/g, '_$1').toLowerCase()} = $${paramCount}`);
        updateValues.push(req.body[key]);
      }
    });

    if (updateFields.length === 0) {
      return res.status(400).json({
        error: 'No fields to update',
        message: 'No valid fields provided for update'
      });
    }

    updateValues.push(id);
    const updateQuery = `
      UPDATE devices 
      SET ${updateFields.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $${paramCount + 1}
      RETURNING id
    `;

    await dbQuery(updateQuery, updateValues);

    // Log activity
    await dbQuery(`
      INSERT INTO activities (device_id, user_id, activity_type, description, old_values, new_values)
      VALUES ($1, $2, $3, $4, $5, $6)
    `, [
      id,
      req.user.id,
      'device_updated',
      `Device ${currentDevice.brand} ${currentDevice.model} updated`,
      JSON.stringify(currentDevice),
      JSON.stringify(req.body)
    ]);

    res.json({
      message: 'Device updated successfully'
    });
  } catch (error) {
    console.error('Update device error:', error);
    res.status(500).json({
      error: 'Failed to update device',
      message: 'An error occurred while updating device'
    });
  }
});

// Delete device
router.delete('/:id', authenticateToken, requireEngineerOrAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const device = await getRow(
      'SELECT brand, model FROM devices WHERE id = $1',
      [id]
    );

    if (!device) {
      return res.status(404).json({
        error: 'Device not found',
        message: 'Device with the specified ID does not exist'
      });
    }

    // Delete device
    await dbQuery('DELETE FROM devices WHERE id = $1', [id]);

    // Log activity
    await dbQuery(`
      INSERT INTO activities (device_id, user_id, activity_type, description)
      VALUES ($1, $2, $3, $4)
    `, [
      id,
      req.user.id,
      'device_deleted',
      `Device ${device.brand} ${device.model} deleted`
    ]);

    res.json({
      message: 'Device deleted successfully'
    });
  } catch (error) {
    console.error('Delete device error:', error);
    res.status(500).json({
      error: 'Failed to delete device',
      message: 'An error occurred while deleting device'
    });
  }
});

// Get device types
router.get('/types/list', authenticateToken, async (req, res) => {
  try {
    const deviceTypes = await getRows(
      'SELECT id, name, description, icon FROM device_types ORDER BY name'
    );

    res.json({ deviceTypes });
  } catch (error) {
    console.error('Get device types error:', error);
    res.status(500).json({
      error: 'Failed to fetch device types',
      message: 'An error occurred while fetching device types'
    });
  }
});

// Get locations
router.get('/locations/list', authenticateToken, async (req, res) => {
  try {
    const locations = await getRows(
      'SELECT id, name, description FROM locations ORDER BY name'
    );

    res.json({ locations });
  } catch (error) {
    console.error('Get locations error:', error);
    res.status(500).json({
      error: 'Failed to fetch locations',
      message: 'An error occurred while fetching locations'
    });
  }
});

module.exports = router; 