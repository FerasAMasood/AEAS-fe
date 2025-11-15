import React from 'react';
import { Link } from 'react-router-dom';

const AdminPage = () => {
  return (
    <div>
      <h1>Admin Page</h1>
      <ul>
        <li>
          <Link to="/admin/manage-device-categories">Manage Device Categories</Link>
        </li>
        <li>
          <Link to="/admin/manage-property-types">Manage Property Types</Link>
        </li>
        <li>
          <Link to="/admin/manage-property-usage">Manage Property Usage</Link>
        </li>
        <li>
          <Link to="/admin/manage-devices">Manage Devices</Link>
        </li>
        <li>
          <Link to="/admin/abbreviations">Manage Abbreviations</Link>
        </li>
        <li>
          <Link to="/admin/templates">Manage Templates</Link>
        </li>
        <li>
          <Link to="/admin/energy-sources">Manage Energy Sources</Link>
        </li>
        <li>
          <Link to="/admin/manage-users">Manage Users</Link>
        </li>
      </ul>
    </div>
  );
};

export default AdminPage;
