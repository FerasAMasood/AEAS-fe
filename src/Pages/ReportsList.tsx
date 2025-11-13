// src/components/ReportsList.tsx

import React, { useEffect, useState } from 'react';
import { api } from '../api';
import PageTitle from '../Components/PageTitle';

interface Property {
    id: number;
    property_name: string;
}

interface Report {
    id: number;
    property: Property;
    report_title: string;
    auditor_name: string;
    date: string;
}

const ReportsList: React.FC = () => {
    const [reports, setReports] = useState<Report[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const fetchReports = async () => {
            try {
                const response = await api.get('/reports');
                setReports(response.data);
            } catch (err) {
                setError('Failed to fetch reports');
            } finally {
                setLoading(false);
            }
        };

        fetchReports();
    }, []);

    const handleGeneratePdf = (reportId: number) => {
        window.open(`http://localhost:8000/api/report-pdf/${reportId}`, '_blank'); // Change URL as needed for your Laravel setup
    };

    if (loading) {
        return <div>Loading...</div>;
    }

    if (error) {
        return <div>{error}</div>;
    }

    return (
        <div className="container">
            <PageTitle title="Reports" />
            <h1 className="mb-4">Reports List</h1>
            <table className="table">
                <thead>
                    <tr>
                        <th>Property Name</th>
                        <th>Report Name</th>
                        <th>Reporter</th>
                        <th>Date</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {reports.map((report) => (
                        <tr key={report.id}>
                            <td>{report.property.property_name}</td>
                            <td><a href={'reports/report-builder/'+report.id}>{report.report_title}</a></td>
                            <td>{report.auditor_name}</td>
                            <td>{new Date(report.date).toLocaleDateString()}</td>
                            {/* <td>
                                <button onClick={() => handleGeneratePdf(report.id)} className="btn btn-primary">
                                    Create PDF
                                </button>
                            </td> */}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

export default ReportsList;
