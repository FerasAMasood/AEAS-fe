import React from 'react';
import { Link } from 'react-router-dom';
import PropertyUsageList from '../ListPages/PropertyUsageList';

const ManagePropertyUsage = () => {
  return (
    <div>
      <h1>Manage Property Usage</h1>
      <Link to="/admin">Back to Admin</Link>
      <p><Link to="/admin/settings/property_usage">Add Property Usage</Link></p>
      <PropertyUsageList />
    </div>
  );
};

export default ManagePropertyUsage;
