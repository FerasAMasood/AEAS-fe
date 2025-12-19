import React, { useState, useEffect } from "react";
import { getAuthHeaders } from "../../utils/auth";
import { useNotification } from "../../contexts/NotificationContext";
import { getApiUrl } from "../../utils/apiConfig";
import "../ListPages/list-pages.css";

// Add inline styles to ensure page doesn't overflow
const pageStyle: React.CSSProperties = {
  width: "100%",
  maxWidth: "100%",
  boxSizing: "border-box",
  overflowX: "hidden",
};

interface User {
  id: number;
  name: string;
  email: string;
  email_verified_at: string | null;
  created_at: string;
  updated_at: string;
}

const ManageUsers: React.FC = () => {
  const { showNotification } = useNotification();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    password_confirmation: "",
  });
  const [formErrors, setFormErrors] = useState<{ [key: string]: string[] }>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${getApiUrl()}/users`, {
        method: "GET",
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error("Failed to load users");
      }

      const data = await response.json();
      setUsers(data);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = () => {
    setEditingUser(null);
    setFormData({
      name: "",
      email: "",
      password: "",
      password_confirmation: "",
    });
    setFormErrors({});
    setShowAddForm(true);
  };

  const handleEdit = (user: User) => {
    setEditingUser(user);
    setFormData({
      name: user.name,
      email: user.email,
      password: "",
      password_confirmation: "",
    });
    setFormErrors({});
    setShowAddForm(true);
  };

  const handleDelete = async (userId: number) => {
    if (!window.confirm("Are you sure you want to delete this user?")) return;

    try {
      const response = await fetch(`${getApiUrl()}/users/${userId}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || "Failed to delete user");
      }

      showNotification("User deleted successfully!", 'success');
      loadUsers();
    } catch (err: any) {
      showNotification(err?.message ?? "Failed to delete user", 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormErrors({});

    try {
      const url = editingUser
        ? `${getApiUrl()}/users/${editingUser.id}`
        : `${getApiUrl()}/users`;
      const method = editingUser ? "PUT" : "POST";

      const payload: any = {
        name: formData.name,
        email: formData.email,
      };

      // When creating a new user, password is required
      // When editing, password is optional (only include if provided)
      if (editingUser) {
        // Editing: only include password if it's provided
        if (formData.password) {
          payload.password = formData.password;
          payload.password_confirmation = formData.password_confirmation;
        }
      } else {
        // Creating: password is always required
        payload.password = formData.password;
        payload.password_confirmation = formData.password_confirmation;
      }

      const response = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.errors) {
          setFormErrors(data.errors);
        } else {
          throw new Error(data.message || "Failed to save user");
        }
        return;
      }

      showNotification(editingUser ? "User updated successfully!" : "User created successfully!", 'success');
      setShowAddForm(false);
      setEditingUser(null);
      setFormData({
        name: "",
        email: "",
        password: "",
        password_confirmation: "",
      });
      loadUsers();
    } catch (err: any) {
      showNotification(err?.message ?? "Failed to save user", 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const getError = (field: string): string | undefined => {
    return formErrors[field]?.[0];
  };

  if (loading) {
    return (
      <div className="page">
        <p>Loading users...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page">
        <p className="text-red-600">{error}</p>
      </div>
    );
  }

  return (
    <div className="page" style={pageStyle}>
      <div style={{ 
        display: "flex", 
        justifyContent: "space-between", 
        alignItems: "center", 
        marginBottom: "20px",
        flexWrap: "wrap",
        gap: "15px",
        width: "100%"
      }}>
        <h1 style={{ margin: 0, flex: "1 1 auto", minWidth: "200px" }}>Manage Users</h1>
        <button
          onClick={handleAdd}
          style={{
            padding: "10px 20px",
            backgroundColor: "#4CAF50",
            color: "white",
            border: "none",
            borderRadius: "4px",
            cursor: "pointer",
            fontSize: "16px",
            whiteSpace: "nowrap",
            flexShrink: 0
          }}
        >
          Add New User
        </button>
      </div>

      {showAddForm && (
        <div
          style={{
            backgroundColor: "#f9f9f9",
            padding: "20px",
            borderRadius: "8px",
            marginBottom: "20px",
            border: "1px solid #ddd",
            width: "100%",
            maxWidth: "100%",
            boxSizing: "border-box",
          }}
        >
          <h2 style={{ marginBottom: "20px" }}>
            {editingUser ? "Edit User" : "Add New User"}
          </h2>
          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: "15px" }}>
              <label htmlFor="name" style={{ display: "block", marginBottom: "5px" }}>
                Name *
              </label>
              <input
                type="text"
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
                style={{
                  width: "100%",
                  padding: "8px",
                  borderRadius: "4px",
                  border: "1px solid #ddd",
                }}
              />
              {getError("name") && (
                <p style={{ color: "red", fontSize: "14px", marginTop: "5px" }}>{getError("name")}</p>
              )}
            </div>

            <div style={{ marginBottom: "15px" }}>
              <label htmlFor="email" style={{ display: "block", marginBottom: "5px" }}>
                Email *
              </label>
              <input
                type="email"
                id="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required
                style={{
                  width: "100%",
                  padding: "8px",
                  borderRadius: "4px",
                  border: "1px solid #ddd",
                }}
              />
              {getError("email") && (
                <p style={{ color: "red", fontSize: "14px", marginTop: "5px" }}>{getError("email")}</p>
              )}
            </div>

            <div style={{ marginBottom: "15px" }}>
              <label htmlFor="password" style={{ display: "block", marginBottom: "5px" }}>
                Password {editingUser ? "(leave blank to keep current)" : "*"}
              </label>
              <input
                type="password"
                id="password"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                required={!editingUser}
                minLength={8}
                style={{
                  width: "100%",
                  padding: "8px",
                  borderRadius: "4px",
                  border: "1px solid #ddd",
                }}
              />
              {getError("password") && (
                <p style={{ color: "red", fontSize: "14px", marginTop: "5px" }}>{getError("password")}</p>
              )}
            </div>

            {(formData.password || !editingUser) && (
              <div style={{ marginBottom: "15px" }}>
                <label htmlFor="password_confirmation" style={{ display: "block", marginBottom: "5px" }}>
                  Confirm Password *
                </label>
                <input
                  type="password"
                  id="password_confirmation"
                  value={formData.password_confirmation}
                  onChange={(e) =>
                    setFormData({ ...formData, password_confirmation: e.target.value })
                  }
                  required={!editingUser || !!formData.password}
                  style={{
                    width: "100%",
                    padding: "8px",
                    borderRadius: "4px",
                    border: "1px solid #ddd",
                  }}
                />
                {formData.password && formData.password !== formData.password_confirmation && (
                  <p style={{ color: "red", fontSize: "14px", marginTop: "5px" }}>
                    Passwords do not match
                  </p>
                )}
              </div>
            )}

            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <button
                type="submit"
                disabled={
                  submitting ||
                  (!editingUser && !formData.password) ||
                  !!(formData.password && formData.password !== formData.password_confirmation)
                }
                style={{
                  padding: "10px 20px",
                  backgroundColor: submitting ? "#ccc" : "#4CAF50",
                  color: "white",
                  border: "none",
                  borderRadius: "4px",
                  cursor: submitting ? "not-allowed" : "pointer",
                  whiteSpace: "nowrap",
                  flexShrink: 0
                }}
              >
                {submitting ? "Saving..." : editingUser ? "Update User" : "Create User"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false);
                  setEditingUser(null);
                  setFormData({
                    name: "",
                    email: "",
                    password: "",
                    password_confirmation: "",
                  });
                  setFormErrors({});
                }}
                style={{
                  padding: "10px 20px",
                  backgroundColor: "#6c757d",
                  color: "white",
                  border: "none",
                  borderRadius: "4px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  flexShrink: 0
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div style={{ overflowX: "auto", width: "100%", maxWidth: "100%" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", backgroundColor: "white", minWidth: "600px" }}>
          <thead>
            <tr style={{ backgroundColor: "#f5f5f5" }}>
              <th style={{ padding: "12px", textAlign: "left", border: "1px solid #ddd" }}>ID</th>
              <th style={{ padding: "12px", textAlign: "left", border: "1px solid #ddd" }}>Name</th>
              <th style={{ padding: "12px", textAlign: "left", border: "1px solid #ddd" }}>Email</th>
              <th style={{ padding: "12px", textAlign: "left", border: "1px solid #ddd" }}>Created At</th>
              <th style={{ padding: "12px", textAlign: "left", border: "1px solid #ddd" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: "20px", textAlign: "center" }}>
                  No users found
                </td>
              </tr>
            ) : (
              users.map((user) => (
                <tr key={user.id}>
                  <td style={{ padding: "12px", border: "1px solid #ddd" }}>{user.id}</td>
                  <td style={{ padding: "12px", border: "1px solid #ddd" }}>{user.name}</td>
                  <td style={{ padding: "12px", border: "1px solid #ddd" }}>{user.email}</td>
                  <td style={{ padding: "12px", border: "1px solid #ddd" }}>
                    {new Date(user.created_at).toLocaleDateString()}
                  </td>
                  <td style={{ padding: "12px", border: "1px solid #ddd" }}>
                    <div style={{ display: "flex", gap: "10px" }}>
                      <button
                        onClick={() => handleEdit(user)}
                        style={{
                          padding: "5px 10px",
                          backgroundColor: "#17a2b8",
                          color: "white",
                          border: "none",
                          borderRadius: "3px",
                          cursor: "pointer",
                        }}
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(user.id)}
                        style={{
                          padding: "5px 10px",
                          backgroundColor: "#dc3545",
                          color: "white",
                          border: "none",
                          borderRadius: "3px",
                          cursor: "pointer",
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ManageUsers;

