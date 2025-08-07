import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Search, 
  Filter, 
  Edit, 
  Trash2, 
  Eye, 
  QrCode,
  Server,
  Wifi,
  Phone,
  Shield,
  Settings,
  Router,
  Switch,
  Loader2
} from 'lucide-react';
import { devicesAPI, qrAPI } from '../services/api';
import { handleApiError } from '../services/api';
import toast from 'react-hot-toast';

interface Device {
  id: string;
  brand: string;
  model: string;
  serial_number: string;
  mac_address: string;
  ip_address: string;
  status: string;
  notes: string;
  firmware_version: string;
  purchase_date: string;
  warranty_expiry: string;
  device_type: string;
  device_icon: string;
  location_name: string;
  assigned_to_name: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

interface DeviceType {
  id: string;
  name: string;
  description: string;
  icon: string;
}

interface Location {
  id: string;
  name: string;
  description: string;
}

const Devices: React.FC = () => {
  const [devices, setDevices] = useState<Device[]>([]);
  const [deviceTypes, setDeviceTypes] = useState<DeviceType[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState({
    deviceType: '',
    status: '',
    location: '',
    brand: ''
  });
  const [showFilters, setShowFilters] = useState(false);
  const [selectedDevices, setSelectedDevices] = useState<string[]>([]);

  useEffect(() => {
    fetchDevices();
    fetchDeviceTypes();
    fetchLocations();
  }, [searchTerm, filters]);

  const fetchDevices = async () => {
    try {
      setLoading(true);
      const params = {
        search: searchTerm,
        deviceType: filters.deviceType,
        status: filters.status,
        location: filters.location,
        brand: filters.brand
      };
      const response = await devicesAPI.getAll(params);
      setDevices(response.data.devices || []);
    } catch (error) {
      console.error('Failed to fetch devices:', error);
      toast.error(handleApiError(error));
    } finally {
      setLoading(false);
    }
  };

  const fetchDeviceTypes = async () => {
    try {
      const response = await devicesAPI.getTypes();
      setDeviceTypes(response.data.deviceTypes || []);
    } catch (error) {
      console.error('Failed to fetch device types:', error);
    }
  };

  const fetchLocations = async () => {
    try {
      const response = await devicesAPI.getLocations();
      setLocations(response.data.locations || []);
    } catch (error) {
      console.error('Failed to fetch locations:', error);
    }
  };

  const handleGenerateQR = async (deviceId: string) => {
    try {
      await qrAPI.generate(deviceId);
      toast.success('QR code generated successfully');
    } catch (error) {
      toast.error(handleApiError(error));
    }
  };

  const handleBulkGenerateQR = async () => {
    if (selectedDevices.length === 0) {
      toast.error('Please select devices to generate QR codes');
      return;
    }

    try {
      await qrAPI.bulkGenerate(selectedDevices);
      toast.success('QR codes generated successfully');
      setSelectedDevices([]);
    } catch (error) {
      toast.error(handleApiError(error));
    }
  };

  const getDeviceIcon = (deviceType: string) => {
    switch (deviceType.toLowerCase()) {
      case 'router': return Router;
      case 'switch': return Switch;
      case 'access point': return Wifi;
      case 'wireless lan controller': return Settings;
      case 'ip phone': return Phone;
      case 'firewall': return Shield;
      default: return Server;
    }
  };

  const getStatusBadge = (status: string) => {
    const statusClasses = {
      active: 'status-badge status-active',
      inactive: 'status-badge status-inactive',
      maintenance: 'status-badge status-maintenance',
      retired: 'status-badge status-retired'
    };
    return <span className={statusClasses[status as keyof typeof statusClasses] || 'status-badge status-inactive'}>{status}</span>;
  };

  const handleSelectDevice = (deviceId: string) => {
    setSelectedDevices(prev => 
      prev.includes(deviceId) 
        ? prev.filter(id => id !== deviceId)
        : [...prev, deviceId]
    );
  };

  const handleSelectAll = () => {
    if (selectedDevices.length === devices.length) {
      setSelectedDevices([]);
    } else {
      setSelectedDevices(devices.map(d => d.id));
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Devices</h1>
          <p className="text-gray-600">Manage your network inventory</p>
        </div>
        <div className="flex items-center space-x-3">
          {selectedDevices.length > 0 && (
            <button
              onClick={handleBulkGenerateQR}
              className="btn-secondary flex items-center"
            >
              <QrCode className="w-4 h-4 mr-2" />
              Generate QR ({selectedDevices.length})
            </button>
          )}
          <button className="btn-primary flex items-center">
            <Plus className="w-4 h-4 mr-2" />
            Add Device
          </button>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="card">
        <div className="card-body">
          <div className="flex flex-col lg:flex-row gap-4">
            {/* Search */}
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search devices..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="input-field pl-10"
                />
              </div>
            </div>

            {/* Filter Toggle */}
            <button
              onClick={() => setShowFilters(!showFilters)}
              className="btn-secondary flex items-center"
            >
              <Filter className="w-4 h-4 mr-2" />
              Filters
            </button>
          </div>

          {/* Filter Options */}
          {showFilters && (
            <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-4">
              <select
                value={filters.deviceType}
                onChange={(e) => setFilters(prev => ({ ...prev, deviceType: e.target.value }))}
                className="input-field"
              >
                <option value="">All Device Types</option>
                {deviceTypes.map(type => (
                  <option key={type.id} value={type.name}>{type.name}</option>
                ))}
              </select>

              <select
                value={filters.status}
                onChange={(e) => setFilters(prev => ({ ...prev, status: e.target.value }))}
                className="input-field"
              >
                <option value="">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="maintenance">Maintenance</option>
                <option value="retired">Retired</option>
              </select>

              <select
                value={filters.location}
                onChange={(e) => setFilters(prev => ({ ...prev, location: e.target.value }))}
                className="input-field"
              >
                <option value="">All Locations</option>
                {locations.map(location => (
                  <option key={location.id} value={location.name}>{location.name}</option>
                ))}
              </select>

              <input
                type="text"
                placeholder="Brand filter..."
                value={filters.brand}
                onChange={(e) => setFilters(prev => ({ ...prev, brand: e.target.value }))}
                className="input-field"
              />
            </div>
          )}
        </div>
      </div>

      {/* Devices Table */}
      <div className="card">
        <div className="card-header">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">
              Network Devices ({devices.length})
            </h3>
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                checked={selectedDevices.length === devices.length && devices.length > 0}
                onChange={handleSelectAll}
                className="rounded border-gray-300 text-purple-600 focus:ring-purple-500"
              />
              <span className="text-sm text-gray-500">Select All</span>
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="table-header">
                  <input type="checkbox" className="rounded border-gray-300 text-purple-600 focus:ring-purple-500" />
                </th>
                <th className="table-header">Device</th>
                <th className="table-header">Type</th>
                <th className="table-header">Location</th>
                <th className="table-header">Status</th>
                <th className="table-header">IP Address</th>
                <th className="table-header">Assigned To</th>
                <th className="table-header">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={8} className="table-cell text-center py-8">
                    <Loader2 className="loading-spinner mx-auto" />
                  </td>
                </tr>
              ) : devices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="table-cell text-center py-8">
                    <Server className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                    <p className="text-gray-500">No devices found</p>
                  </td>
                </tr>
              ) : (
                devices.map((device) => {
                  const DeviceIcon = getDeviceIcon(device.device_type);
                  return (
                    <tr key={device.id} className="hover:bg-gray-50">
                      <td className="table-cell">
                        <input
                          type="checkbox"
                          checked={selectedDevices.includes(device.id)}
                          onChange={() => handleSelectDevice(device.id)}
                          className="rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                        />
                      </td>
                      <td className="table-cell">
                        <div className="flex items-center">
                          <DeviceIcon className="w-5 h-5 text-purple-600 mr-3" />
                          <div>
                            <div className="text-sm font-medium text-gray-900">
                              {device.brand} {device.model}
                            </div>
                            <div className="text-sm text-gray-500">
                              SN: {device.serial_number}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="table-cell">
                        <span className="text-sm text-gray-900">{device.device_type}</span>
                      </td>
                      <td className="table-cell">
                        <span className="text-sm text-gray-900">{device.location_name}</span>
                      </td>
                      <td className="table-cell">
                        {getStatusBadge(device.status)}
                      </td>
                      <td className="table-cell">
                        <span className="text-sm text-gray-900">{device.ip_address || '-'}</span>
                      </td>
                      <td className="table-cell">
                        <span className="text-sm text-gray-900">{device.assigned_to_name || '-'}</span>
                      </td>
                      <td className="table-cell">
                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => {}} // View device
                            className="p-1 text-gray-400 hover:text-gray-600"
                            title="View"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {}} // Edit device
                            className="p-1 text-gray-400 hover:text-gray-600"
                            title="Edit"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleGenerateQR(device.id)}
                            className="p-1 text-gray-400 hover:text-purple-600"
                            title="Generate QR"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {}} // Delete device
                            className="p-1 text-gray-400 hover:text-red-600"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Devices; 