import React from 'react';
import { Link } from 'react-router-dom';
import PropertyTypeList from '../ListPages/PropertyTypeList';

const ManagePropertyTypes = () => {
  return (
    <div>
      <h1>Manage Property Types</h1>
      <Link to="/admin">Back to Admin</Link>
      <p> <Link to="/admin/settings/property_type">add Property Type</Link></p>
      <PropertyTypeList />
    </div>
  );
};

export default ManagePropertyTypes;
