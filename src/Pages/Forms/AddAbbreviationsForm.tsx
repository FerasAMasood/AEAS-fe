import React, { useEffect, useState } from 'react';
import Select from 'react-select';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import axios from 'axios';
import { useNotification } from '../../contexts/NotificationContext';

interface AbbreviationOption {
  value: number;
  label: string;
}

interface AddAbbreviationsFormProps {
  reportId?: number;
}

const AddAbbreviationsForm: React.FC<AddAbbreviationsFormProps> = ({ reportId }) => {
  const { showNotification } = useNotification();
  const [abbreviations, setAbbreviations] = useState<AbbreviationOption[]>([]);
  const [selectedAbbreviations, setSelectedAbbreviations] = useState<AbbreviationOption[]>([]);
  const navigate = useNavigate();
  const location = useLocation();
  
  // Extract reportId from URL if not passed as prop
  const { id } = useParams<{ id: string }>()
  const resolvedReportId = reportId ?? id;

  useEffect(() => {
    // Fetch abbreviations from API
    axios.get('http://localhost:8000/api/abbreviations')
      .then(response => {
        const options = response.data.map((abbr: { id: number, abbreviation: string, meaning: string }) => ({
          value: abbr.id,
          label: `${abbr.abbreviation} (${abbr.meaning})`,
        }));
        setAbbreviations(options);
      })
      .catch(error => {
        console.error("Error fetching abbreviations:", error);
      });
  }, []);

  
  useEffect(()=>{
    if (!id || !abbreviations.length) {
      return;
    }
    axios.get('http://localhost:8000/api/report-abbreviations/'+id)
      .then(response => {
        const selected = response.data.map((abb:any)=>{
            return abbreviations.find((abbreviation)=> abb === abbreviation.value)
        })
        setSelectedAbbreviations(selected)
      })
      .catch(error => {
        console.error("Error fetching properties:", error);
      });

    ///report-abbreviations/{reportId}
  },[id, abbreviations]);
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    if (!resolvedReportId) {
      showNotification("Report ID is required.", 'error');
      return;
    }

    const abbreviationIds = selectedAbbreviations.map(abbr => abbr.value);

    axios.post('http://localhost:8000/api/report-abbreviations', {
      report_id: resolvedReportId,
      abbreviation_ids: abbreviationIds
    })
    .then(() => {
      navigate(`/add-summary-report/${resolvedReportId}`);
    })
    .catch(error => {
      console.error("Error adding abbreviations:", error);
    });
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 space-y-4">
      <div>
        <label htmlFor="abbreviations" className="block text-sm font-medium">Select Abbreviations</label>
        <Select
          id="abbreviations"
          options={abbreviations}
          value={selectedAbbreviations}
          onChange={(options) => setSelectedAbbreviations(options as AbbreviationOption[])}
          isMulti
          isSearchable
          placeholder="Select abbreviations..."
          className="mt-1"
        />
      </div>
      <button onClick={()=>{navigate(`/add-report/0/${id}`)}} style={{background:'rgba(100, 100,255,255)'}} className="bg-red-700 mt-4 p-2 text-white rounded">
        previous step
      </button>
      <button type="submit" style={{background:'rgba(100, 100,255,255)'}} className="bg-red-700 mt-4 p-2 text-white rounded">
        Next step
      </button>
    </form>
  );
};

export default AddAbbreviationsForm;
