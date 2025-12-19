
import React, { useEffect, useState } from 'react';
import { useForm, SubmitHandler } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { getAuthHeaders } from '../../utils/auth';
import { getApiUrl } from '../../utils/apiConfig';

interface AbbreviationFormInputs {
  abbreviation: string;
  meaning: string;
}

const AddAbbreviation: React.FC = () => {
  const { id } = useParams<{ id?: string }>();
  const isEditMode = !!id;
  const { register, handleSubmit, formState: { errors }, setValue } = useForm<AbbreviationFormInputs>();
  const navigate = useNavigate();
  const [loadingData, setLoadingData] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (isEditMode && id) {
      setLoadingData(true);
      fetch(`${getApiUrl()}/abbreviations/${id}`, {
        method: 'GET',
        headers: getAuthHeaders(),
      })
      .then(response => {
        if (!response.ok) {
          throw new Error('Failed to load abbreviation');
        }
        return response.json();
      })
      .then(data => {
        setValue('abbreviation', data.abbreviation);
        setValue('meaning', data.meaning);
      })
      .catch(error => {
        console.error('Error loading abbreviation:', error);
        setError('Failed to load data');
      })
      .finally(() => {
        setLoadingData(false);
      });
    }
  }, [id, isEditMode, setValue]);

  const onSubmit: SubmitHandler<AbbreviationFormInputs> = async data => {
    setSubmitting(true);
    setError(null);
    setSuccess(false);

    try {
      const url = isEditMode 
        ? `${getApiUrl()}/abbreviations/${id}`
        : `${getApiUrl()}/abbreviations`;
      const method = isEditMode ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Failed to ${isEditMode ? 'update' : 'create'} abbreviation`);
      }

      setSuccess(true);
      setTimeout(() => {
        if (isEditMode) {
          navigate(`/abbreviations/view/${id}`);
        } else {
          navigate('/admin/abbreviations');
        }
      }, 1500);
    } catch (err: any) {
      setError(err?.message || `Failed to ${isEditMode ? 'update' : 'create'} abbreviation`);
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
      <h2 style={{ marginBottom: "20px" }}>{isEditMode ? 'Edit' : 'Add New'} Abbreviation</h2>
      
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
          Abbreviation {isEditMode ? 'updated' : 'created'} successfully! Redirecting...
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="mb-3" style={{ marginBottom: "20px" }}>
          <label htmlFor="abbreviation" className="form-label" style={{ display: "block", marginBottom: "5px", fontWeight: "bold" }}>
            Abbreviation *
          </label>
          <input 
            type="text" 
            id="abbreviation" 
            className="form-control" 
            style={{
              width: "100%",
              padding: "8px",
              borderRadius: "4px",
              border: "1px solid #ddd",
              fontSize: "16px"
            }}
            {...register('abbreviation', { required: 'Abbreviation is required' })} 
            disabled={submitting || loadingData}
          />
          {errors.abbreviation && (
            <p style={{ color: "red", fontSize: "14px", marginTop: "5px" }}>{errors.abbreviation.message}</p>
          )}
        </div>
        <div className="mb-3" style={{ marginBottom: "20px" }}>
          <label htmlFor="meaning" className="form-label" style={{ display: "block", marginBottom: "5px", fontWeight: "bold" }}>
            Meaning *
          </label>
          <input 
            type="text" 
            id="meaning" 
            className="form-control" 
            style={{
              width: "100%",
              padding: "8px",
              borderRadius: "4px",
              border: "1px solid #ddd",
              fontSize: "16px"
            }}
            {...register('meaning', { required: 'Meaning is required' })} 
            disabled={submitting || loadingData}
          />
          {errors.meaning && (
            <p style={{ color: "red", fontSize: "14px", marginTop: "5px" }}>{errors.meaning.message}</p>
          )}
        </div>
        <button 
          type="submit" 
          className="btn btn-primary"
          disabled={submitting || loadingData}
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
          {submitting ? (isEditMode ? 'Updating...' : 'Adding...') : (isEditMode ? 'Update Abbreviation' : 'Add Abbreviation')}
        </button>
      </form>
    </div>
  );
};

export default AddAbbreviation;
