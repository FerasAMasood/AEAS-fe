// src/components/LookupForm.tsx
import React, { useEffect, useState } from 'react';
import { useForm, SubmitHandler } from 'react-hook-form';
import { useParams, useNavigate } from 'react-router-dom';
import { getAuthHeaders } from '../../utils/auth';

interface LookupFormInputs {
  lookup_value: string;
  device_category?: string;
}

interface LookupFormProps {
  settingsType?: string;
}

const serverURL = 'http://localhost:8000';
const LookupForm: React.FC<LookupFormProps> = ({ settingsType: propSettingsType }) => {
  const { settingsType: paramSettingsType, id } = useParams<{ settingsType?: string; id?: string }>();
  const settingsType = propSettingsType || paramSettingsType || '';
  const isEditMode = !!id;
  const { register, handleSubmit, formState: { errors }, setValue } = useForm<LookupFormInputs>();
  const [deviceCategories, setDeviceCategories] = useState<{ id: string; lookup_value: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (settingsType === 'devices') {
      setLoading(true);
      // Fetch device categories
      fetch(`${serverURL}/api/lookups-search/?lookup_table=property_devices&lookup_field=device_category`, {
        method: 'GET',
        headers: getAuthHeaders(),
      })
      .then(response => {
        if (!response.ok) {
          throw new Error('Failed to fetch device categories');
        }
        return response.json();
      })
      .then(data => {
        setDeviceCategories(data.map((item: any) => ({ id: item.id, lookup_value: item.lookup_value })));
      })
      .catch(error => {
        console.error('Error fetching device categories:', error);
        setError('Failed to load device categories');
      })
      .finally(() => {
        setLoading(false);
      });
    }
  }, [settingsType]);

  // Load existing data if editing
  useEffect(() => {
    if (isEditMode && id) {
      setLoadingData(true);
      fetch(`${serverURL}/api/lookups/${id}`, {
        method: 'GET',
        headers: getAuthHeaders(),
      })
      .then(response => {
        if (!response.ok) {
          throw new Error('Failed to load lookup data');
        }
        return response.json();
      })
      .then(data => {
        setValue('lookup_value', data.lookup_value);
        if (data.parent_category) {
          setValue('device_category', data.parent_category.lookup_value);
        }
      })
      .catch(error => {
        console.error('Error loading lookup data:', error);
        setError('Failed to load data');
      })
      .finally(() => {
        setLoadingData(false);
      });
    }
  }, [id, isEditMode, setValue]);

  const onSubmit: SubmitHandler<LookupFormInputs> = async (data) => {
    setSubmitting(true);
    setError(null);
    setSuccess(false);

    try {
      const lookupKey = data.lookup_value
        .split(' ')
        .slice(0, 3)
        .map(word => word.charAt(0))
        .join('')
        .toUpperCase();

      const lookupEntry: any = {
        lookup_key: lookupKey,
        lookup_table: settingsType === 'device_categories' || settingsType === 'devices' ? 'property_devices' : 'property',
        lookup_field: settingsType === 'device_categories' ? 'device_category' : settingsType,
        lookup_value: data.lookup_value,
      };

      // If it's a device, we need to find the category ID
      if (settingsType === 'devices' && data.device_category) {
        const category = deviceCategories.find(cat => cat.lookup_value === data.device_category);
        if (category) {
          lookupEntry.category = category.id;
        }
      }

      const url = isEditMode ? `${serverURL}/api/lookups/${id}` : `${serverURL}/api/lookups`;
      const method = isEditMode ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(lookupEntry),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Failed to ${isEditMode ? 'update' : 'create'} lookup entry`);
      }

      setSuccess(true);
      setTimeout(() => {
        if (isEditMode) {
          navigate(`/devices/view/${id}`);
        } else {
          navigate(-1); // Navigate back after success
        }
      }, 1500);
    } catch (err: any) {
      setError(err?.message || 'Failed to create lookup entry');
      console.error('Error creating lookup entry:', err);
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingData) {
    return (
      <div className="page" style={{ padding: "20px" }}>
        <p>Loading...</p>
      </div>
    );
  }

  return (
    <div className="page" style={{ padding: "20px" }}>
      <h1 style={{ marginBottom: "20px" }}>
        {isEditMode ? 'Edit' : 'Add'} {settingsType?.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) || 'Item'}
      </h1>
      
      <button
        className="btn btn-secondary mb-3"
        onClick={() => navigate(-1)}
        style={{ marginBottom: "20px" }}
      >
        Back
      </button>

      {error && (
        <div className="alert alert-danger" role="alert" style={{ 
          padding: "10px 15px", 
          backgroundColor: "#f8d7da", 
          color: "#721c24", 
          borderRadius: "4px",
          marginBottom: "20px"
        }}>
          {error}
        </div>
      )}

      {success && (
        <div className="alert alert-success" role="alert" style={{ 
          padding: "10px 15px", 
          backgroundColor: "#d4edda", 
          color: "#155724", 
          borderRadius: "4px",
          marginBottom: "20px"
        }}>
          {settingsType?.replace(/_/g, ' ')} {isEditMode ? 'updated' : 'created'} successfully! Redirecting...
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="mb-3" style={{ marginBottom: "20px" }}>
          <label htmlFor="lookup_value" className="form-label" style={{ display: "block", marginBottom: "5px", fontWeight: "bold" }}>
            {settingsType === 'devices' ? 'Device Name' : settingsType?.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())} *
          </label>
          <input
            type="text"
            id="lookup_value"
            className="form-control"
            style={{
              width: "100%",
              padding: "8px",
              borderRadius: "4px",
              border: "1px solid #ddd",
              fontSize: "16px"
            }}
            {...register('lookup_value', { required: `${settingsType?.replace(/_/g, ' ')} is required` })}
            disabled={submitting}
          />
          {errors.lookup_value && (
            <p style={{ color: "red", fontSize: "14px", marginTop: "5px" }}>{errors.lookup_value.message}</p>
          )}
        </div>
        
        {settingsType === 'devices' && (
          <div className="mb-3" style={{ marginBottom: "20px" }}>
            <label htmlFor="device_category" className="form-label" style={{ display: "block", marginBottom: "5px", fontWeight: "bold" }}>
              Device Category *
            </label>
            {loading ? (
              <p>Loading categories...</p>
            ) : (
              <select
                id="device_category"
                className="form-select"
                style={{
                  width: "100%",
                  padding: "8px",
                  borderRadius: "4px",
                  border: "1px solid #ddd",
                  fontSize: "16px"
                }}
                {...register('device_category', { required: 'Device category is required' })}
                disabled={submitting || loading}
              >
                <option value="">Select a category</option>
                {deviceCategories.map((category) => (
                  <option key={category.id} value={category.lookup_value}>
                    {category.lookup_value}
                  </option>
                ))}
              </select>
            )}
            {errors.device_category && (
              <p style={{ color: "red", fontSize: "14px", marginTop: "5px" }}>{errors.device_category.message}</p>
            )}
          </div>
        )}
        
        <button 
          type="submit" 
          className="btn btn-primary"
          disabled={submitting || loading || loadingData}
          style={{
            padding: "10px 20px",
            backgroundColor: submitting ? "#ccc" : "#007bff",
            color: "white",
            border: "none",
            borderRadius: "4px",
            cursor: submitting ? "not-allowed" : "pointer",
            fontSize: "16px"
          }}
        >
          {submitting ? (isEditMode ? 'Updating...' : 'Submitting...') : (isEditMode ? 'Update' : 'Submit')}
        </button>
      </form>
    </div>
  );
};

export default LookupForm;
