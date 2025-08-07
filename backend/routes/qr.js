const express = require('express');
const QRCode = require('qrcode');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { query: dbQuery, getRow } = require('../config/database');

const router = express.Router();

// Generate QR code for a device
router.post('/generate/:deviceId', authenticateToken, requirePermission('devices', 'read'), async (req, res) => {
  try {
    const { deviceId } = req.params;

    // Get device information
    const device = await getRow(`
      SELECT d.*, dt.name as device_type, l.name as location_name
      FROM devices d
      JOIN device_types dt ON d.device_type_id = dt.id
      LEFT JOIN locations l ON d.location_id = l.id
      WHERE d.id = $1
    `, [deviceId]);

    if (!device) {
      return res.status(404).json({
        error: 'Device not found',
        message: 'Device with the specified ID does not exist'
      });
    }

    // Create QR data with device information
    const qrData = {
      deviceId: device.id,
      brand: device.brand,
      model: device.model,
      serialNumber: device.serial_number,
      deviceType: device.device_type,
      location: device.location_name,
      timestamp: new Date().toISOString()
    };

    // Generate QR code as data URL
    const qrCodeDataUrl = await QRCode.toDataURL(JSON.stringify(qrData), {
      errorCorrectionLevel: 'M',
      type: 'image/png',
      quality: 0.92,
      margin: 1,
      color: {
        dark: '#4C1D95', // Purple color for SCB branding
        light: '#FFFFFF'
      }
    });

    // Store QR code data in database
    await dbQuery(`
      INSERT INTO qr_codes (device_id, qr_data)
      VALUES ($1, $2)
      ON CONFLICT (device_id) DO UPDATE SET qr_data = $2, created_at = CURRENT_TIMESTAMP
    `, [deviceId, JSON.stringify(qrData)]);

    res.json({
      message: 'QR code generated successfully',
      qrCode: qrCodeDataUrl,
      device: {
        id: device.id,
        brand: device.brand,
        model: device.model,
        serialNumber: device.serial_number,
        deviceType: device.device_type,
        location: device.location_name
      }
    });
  } catch (error) {
    console.error('Generate QR code error:', error);
    res.status(500).json({
      error: 'Failed to generate QR code',
      message: 'An error occurred while generating QR code'
    });
  }
});

// Get QR code for a device
router.get('/device/:deviceId', authenticateToken, requirePermission('devices', 'read'), async (req, res) => {
  try {
    const { deviceId } = req.params;

    // Get QR code data from database
    const qrCode = await getRow(
      'SELECT qr_data, created_at FROM qr_codes WHERE device_id = $1',
      [deviceId]
    );

    if (!qrCode) {
      return res.status(404).json({
        error: 'QR code not found',
        message: 'QR code for this device has not been generated'
      });
    }

    // Generate QR code image
    const qrCodeDataUrl = await QRCode.toDataURL(qrCode.qr_data, {
      errorCorrectionLevel: 'M',
      type: 'image/png',
      quality: 0.92,
      margin: 1,
      color: {
        dark: '#4C1D95', // Purple color for SCB branding
        light: '#FFFFFF'
      }
    });

    res.json({
      qrCode: qrCodeDataUrl,
      data: JSON.parse(qrCode.qr_data),
      createdAt: qrCode.created_at
    });
  } catch (error) {
    console.error('Get QR code error:', error);
    res.status(500).json({
      error: 'Failed to get QR code',
      message: 'An error occurred while getting QR code'
    });
  }
});

// Scan QR code (decode and return device information)
router.post('/scan', authenticateToken, requirePermission('devices', 'read'), async (req, res) => {
  try {
    const { qrData } = req.body;

    if (!qrData) {
      return res.status(400).json({
        error: 'QR data required',
        message: 'QR code data is required for scanning'
      });
    }

    let decodedData;
    try {
      decodedData = JSON.parse(qrData);
    } catch (error) {
      return res.status(400).json({
        error: 'Invalid QR code',
        message: 'The scanned QR code is not valid'
      });
    }

    // Validate required fields
    if (!decodedData.deviceId) {
      return res.status(400).json({
        error: 'Invalid QR code',
        message: 'QR code does not contain valid device information'
      });
    }

    // Get device information
    const device = await getRow(`
      SELECT 
        d.*,
        dt.name as device_type, dt.icon as device_icon,
        l.name as location_name,
        u.first_name || ' ' || u.last_name as assigned_to_name,
        creator.first_name || ' ' || creator.last_name as created_by_name
      FROM devices d
      JOIN device_types dt ON d.device_type_id = dt.id
      LEFT JOIN locations l ON d.location_id = l.id
      LEFT JOIN users u ON d.assigned_to = u.id
      JOIN users creator ON d.created_by = creator.id
      WHERE d.id = $1
    `, [decodedData.deviceId]);

    if (!device) {
      return res.status(404).json({
        error: 'Device not found',
        message: 'Device referenced in QR code does not exist'
      });
    }

    // Log scan activity
    await dbQuery(`
      INSERT INTO activities (device_id, user_id, activity_type, description)
      VALUES ($1, $2, $3, $4)
    `, [
      device.id,
      req.user.id,
      'qr_scan',
      `QR code scanned by ${req.user.first_name} ${req.user.last_name}`
    ]);

    res.json({
      message: 'QR code scanned successfully',
      device: {
        id: device.id,
        brand: device.brand,
        model: device.model,
        serialNumber: device.serial_number,
        macAddress: device.mac_address,
        ipAddress: device.ip_address,
        deviceType: device.device_type,
        deviceIcon: device.device_icon,
        location: device.location_name,
        status: device.status,
        notes: device.notes,
        firmwareVersion: device.firmware_version,
        purchaseDate: device.purchase_date,
        warrantyExpiry: device.warranty_expiry,
        assignedTo: device.assigned_to_name,
        createdBy: device.created_by_name,
        createdAt: device.created_at,
        updatedAt: device.updated_at
      }
    });
  } catch (error) {
    console.error('Scan QR code error:', error);
    res.status(500).json({
      error: 'Failed to scan QR code',
      message: 'An error occurred while scanning QR code'
    });
  }
});

// Bulk generate QR codes for multiple devices
router.post('/bulk-generate', authenticateToken, requirePermission('devices', 'read'), async (req, res) => {
  try {
    const { deviceIds } = req.body;

    if (!deviceIds || !Array.isArray(deviceIds) || deviceIds.length === 0) {
      return res.status(400).json({
        error: 'Invalid request',
        message: 'Device IDs array is required'
      });
    }

    const results = [];

    for (const deviceId of deviceIds) {
      try {
        // Get device information
        const device = await getRow(`
          SELECT d.*, dt.name as device_type, l.name as location_name
          FROM devices d
          JOIN device_types dt ON d.device_type_id = dt.id
          LEFT JOIN locations l ON d.location_id = l.id
          WHERE d.id = $1
        `, [deviceId]);

        if (!device) {
          results.push({
            deviceId,
            success: false,
            error: 'Device not found'
          });
          continue;
        }

        // Create QR data
        const qrData = {
          deviceId: device.id,
          brand: device.brand,
          model: device.model,
          serialNumber: device.serial_number,
          deviceType: device.device_type,
          location: device.location_name,
          timestamp: new Date().toISOString()
        };

        // Generate QR code
        const qrCodeDataUrl = await QRCode.toDataURL(JSON.stringify(qrData), {
          errorCorrectionLevel: 'M',
          type: 'image/png',
          quality: 0.92,
          margin: 1,
          color: {
            dark: '#4C1D95',
            light: '#FFFFFF'
          }
        });

        // Store in database
        await dbQuery(`
          INSERT INTO qr_codes (device_id, qr_data)
          VALUES ($1, $2)
          ON CONFLICT (device_id) DO UPDATE SET qr_data = $2, created_at = CURRENT_TIMESTAMP
        `, [deviceId, JSON.stringify(qrData)]);

        results.push({
          deviceId,
          success: true,
          qrCode: qrCodeDataUrl,
          device: {
            brand: device.brand,
            model: device.model,
            serialNumber: device.serial_number
          }
        });
      } catch (error) {
        results.push({
          deviceId,
          success: false,
          error: error.message
        });
      }
    }

    res.json({
      message: 'Bulk QR code generation completed',
      results
    });
  } catch (error) {
    console.error('Bulk generate QR codes error:', error);
    res.status(500).json({
      error: 'Failed to generate QR codes',
      message: 'An error occurred while generating QR codes'
    });
  }
});

module.exports = router; 