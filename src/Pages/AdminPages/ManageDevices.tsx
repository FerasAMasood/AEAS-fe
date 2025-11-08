import React from 'react';
import { Link } from 'react-router-dom';
import DevicesList from '../ListPages/DevicesList';

const ManageDevices = () => {
  return (
    <div>
      <Link to="/admin">Back to Admin</Link>
      <h1>Manage Devices</h1>
      <p><Link to="/admin/settings/devices">Add Devices</Link></p>
      <DevicesList/>
    </div>
  );
};

export default ManageDevices;
