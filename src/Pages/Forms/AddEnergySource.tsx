// src/pages/AddEnergySource.tsx
import React from 'react';
import { useForm, SubmitHandler } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import api from '../../api/api';

interface EnergySourceFormInputs {
  name: string;
  unit: string;
  type: 'thermal' | 'electricity';
}

const AddEnergySource: React.FC = () => {
  const { register, handleSubmit } = useForm<EnergySourceFormInputs>();
  const navigate = useNavigate();

  const onSubmit: SubmitHandler<EnergySourceFormInputs> = async (data) => {
    await api.post('energy-sources', data);
    navigate('/admin/energy-sources');
  };

  return (
    <div>
      <h2>Add New Energy Source</h2>
      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="mb-3">
          <label htmlFor="name" className="form-label">Name</label>
          <input
            type="text"
            id="name"
            className="form-control"
            {...register('name', { required: true })}
          />
        </div>
        <div className="mb-3">
          <label htmlFor="unit" className="form-label">Unit</label>
          <input
            type="text"
            id="unit"
            className="form-control"
            {...register('unit', { required: true })}
          />
        </div>
        <div className="mb-3">
          <label htmlFor="type" className="form-label">Type</label>
          <select
            id="type"
            className="form-control"
            {...register('type', { required: true })}
          >
            <option value="thermal">Thermal</option>
            <option value="electricity">Electricity</option>
          </select>
        </div>
        <button type="submit" className="btn btn-primary">
          Add Energy Source
        </button>
      </form>
    </div>
  );
};

export default AddEnergySource;
