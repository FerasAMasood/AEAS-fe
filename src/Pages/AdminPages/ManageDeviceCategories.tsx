import React from 'react';
import { Link } from 'react-router-dom';
import CategoriesList from '../ListPages/CategoriesList';

const ManageDeviceCategories = () => {
  return (
    <div>
      <h1>Manage Device Categories</h1>
      <Link to="/admin">Back to Admin</Link>
      <p><Link to="/admin/settings/device_categories">Add Device Categories</Link></p>
            <CategoriesList/>
    </div>
  );
};

export default ManageDeviceCategories;
