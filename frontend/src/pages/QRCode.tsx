import React, { useState, useEffect } from 'react';
import { 
  QrCode, 
  Download, 
  Camera, 
  Upload, 
  Search,
  Printer,
  Share2,
  Loader2,
  AlertCircle,
  CheckCircle
} from 'lucide-react';
import { qrAPI, devicesAPI } from '../services/api';
import { handleApiError } from '../services/api';
import toast from 'react-hot-toast';

interface QRCodeData {
  qrCode: string;
  device: {
    id: string;
    brand: string;
    model: string;
    serialNumber: string;
    deviceType: string;
    location: string;
  };
  createdAt: string;
}

interface Device {
  id: string;
  brand: string;
  model: string;
  serial_number: string;
  device_type: string;
  location_name: string;
}

const QRCode: React.FC = () => {
  const [qrCodes, setQrCodes] = useState<QRCodeData[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedDevice, setSelectedDevice] = useState<string>('');
  const [scanResult, setScanResult] = useState<any>(null);
  const [showScanner, setShowScanner] = useState(false);

  useEffect(() => {
    fetchDevices();
  }, []);

  const fetchDevices = async () => {
    try {
      const response = await devicesAPI.getAll();
      setDevices(response.data.devices || []);
    } catch (error) {
      console.error('Failed to fetch devices:', error);
      toast.error(handleApiError(error));
    }
  };

  const handleGenerateQR = async () => {
    if (!selectedDevice) {
      toast.error('Please select a device');
      return;
    }

    try {
      setLoading(true);
      const response = await qrAPI.generate(selectedDevice);
      const newQRCode: QRCodeData = {
        qrCode: response.data.qrCode,
        device: response.data.device,
        createdAt: new Date().toISOString()
      };
      setQrCodes(prev => [newQRCode, ...prev]);
      toast.success('QR code generated successfully');
    } catch (error) {
      console.error('Failed to generate QR code:', error);
      toast.error(handleApiError(error));
    } finally {
      setLoading(false);
    }
  };

  const handleScanQR = async (qrData: string) => {
    try {
      setLoading(true);
      const response = await qrAPI.scan(qrData);
      setScanResult(response.data.device);
      toast.success('QR code scanned successfully');
    } catch (error) {
      console.error('Failed to scan QR code:', error);
      toast.error(handleApiError(error));
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const result = e.target?.result as string;
        // In a real implementation, you would decode the QR code from the image
        // For now, we'll simulate scanning
        handleScanQR(result);
      };
      reader.readAsText(file);
    }
  };

  const downloadQRCode = (qrCodeDataUrl: string, deviceName: string) => {
    const link = document.createElement('a');
    link.href = qrCodeDataUrl;
    link.download = `${deviceName}-qr-code.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const printQRCode = (qrCodeDataUrl: string) => {
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>QR Code Print</title>
            <style>
              body { margin: 0; padding: 20px; text-align: center; }
              img { max-width: 300px; height: auto; }
            </style>
          </head>
          <body>
            <img src="${qrCodeDataUrl}" alt="QR Code" />
            <script>window.print();</script>
          </body>
        </html>
      `);
      printWindow.document.close();
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">QR Code Management</h1>
          <p className="text-gray-600">Generate and scan QR codes for devices</p>
        </div>
      </div>

      {/* Generate QR Code Section */}
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-semibold text-gray-900">Generate QR Code</h3>
        </div>
        <div className="card-body">
          <div className="flex flex-col lg:flex-row gap-4">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Select Device
              </label>
              <select
                value={selectedDevice}
                onChange={(e) => setSelectedDevice(e.target.value)}
                className="input-field"
              >
                <option value="">Choose a device...</option>
                {devices.map((device) => (
                  <option key={device.id} value={device.id}>
                    {device.brand} {device.model} - {device.serial_number}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button
                onClick={handleGenerateQR}
                disabled={loading || !selectedDevice}
                className="btn-primary flex items-center"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <QrCode className="w-4 h-4 mr-2" />
                )}
                Generate QR Code
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Scan QR Code Section */}
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-semibold text-gray-900">Scan QR Code</h3>
        </div>
        <div className="card-body">
          <div className="flex flex-col lg:flex-row gap-4">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                QR Code Data
              </label>
              <textarea
                placeholder="Paste QR code data here or upload an image..."
                className="input-field h-24 resize-none"
                onChange={(e) => {
                  if (e.target.value.trim()) {
                    handleScanQR(e.target.value);
                  }
                }}
              />
            </div>
            <div className="flex items-end space-x-2">
              <label className="btn-secondary flex items-center cursor-pointer">
                <Upload className="w-4 h-4 mr-2" />
                Upload Image
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              <button
                onClick={() => setShowScanner(!showScanner)}
                className="btn-secondary flex items-center"
              >
                <Camera className="w-4 h-4 mr-2" />
                Camera
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Scan Result */}
      {scanResult && (
        <div className="card">
          <div className="card-header">
            <h3 className="text-lg font-semibold text-gray-900">Scan Result</h3>
          </div>
          <div className="card-body">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h4 className="font-medium text-gray-900 mb-4">Device Information</h4>
                <dl className="space-y-3">
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Device</dt>
                    <dd className="text-sm text-gray-900">{scanResult.brand} {scanResult.model}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Serial Number</dt>
                    <dd className="text-sm text-gray-900">{scanResult.serialNumber}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Device Type</dt>
                    <dd className="text-sm text-gray-900">{scanResult.deviceType}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Location</dt>
                    <dd className="text-sm text-gray-900">{scanResult.location}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Status</dt>
                    <dd className="text-sm text-gray-900">{scanResult.status}</dd>
                  </div>
                </dl>
              </div>
              <div className="flex items-center justify-center">
                <div className="text-center">
                  <CheckCircle className="w-12 h-12 text-green-600 mx-auto mb-3" />
                  <p className="text-sm text-gray-600">QR code scanned successfully</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Generated QR Codes */}
      {qrCodes.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 className="text-lg font-semibold text-gray-900">Generated QR Codes</h3>
          </div>
          <div className="card-body">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {qrCodes.map((qrCode, index) => (
                <div key={index} className="qr-container">
                  <div className="text-center mb-4">
                    <h4 className="font-medium text-gray-900">
                      {qrCode.device.brand} {qrCode.device.model}
                    </h4>
                    <p className="text-sm text-gray-500">SN: {qrCode.device.serialNumber}</p>
                    <p className="text-xs text-gray-400">
                      {new Date(qrCode.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex justify-center mb-4">
                    <img
                      src={qrCode.qrCode}
                      alt="QR Code"
                      className="qr-code w-48 h-48"
                    />
                  </div>
                  <div className="flex justify-center space-x-2">
                    <button
                      onClick={() => downloadQRCode(qrCode.qrCode, `${qrCode.device.brand}-${qrCode.device.model}`)}
                      className="btn-secondary flex items-center text-xs"
                    >
                      <Download className="w-3 h-3 mr-1" />
                      Download
                    </button>
                    <button
                      onClick={() => printQRCode(qrCode.qrCode)}
                      className="btn-secondary flex items-center text-xs"
                    >
                      <Printer className="w-3 h-3 mr-1" />
                      Print
                    </button>
                    <button
                      onClick={() => navigator.share && navigator.share({
                        title: `${qrCode.device.brand} ${qrCode.device.model}`,
                        text: `QR Code for ${qrCode.device.brand} ${qrCode.device.model}`,
                        url: qrCode.qrCode
                      })}
                      className="btn-secondary flex items-center text-xs"
                    >
                      <Share2 className="w-3 h-3 mr-1" />
                      Share
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Camera Scanner Modal */}
      {showScanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Camera Scanner</h3>
              <button
                onClick={() => setShowScanner(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                ×
              </button>
            </div>
            <div className="text-center py-8">
              <Camera className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <p className="text-gray-500">Camera scanner not implemented</p>
              <p className="text-sm text-gray-400 mt-2">
                Use the upload or paste functionality instead
              </p>
            </div>
            <div className="flex justify-end">
              <button
                onClick={() => setShowScanner(false)}
                className="btn-secondary"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default QRCode; 