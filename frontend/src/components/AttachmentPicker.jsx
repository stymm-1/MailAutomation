import { useState } from 'react';
import axios from 'axios';

const API_BASE = '/api';

export default function AttachmentPicker({ attachments = [], onChange }) {
  const [uploading, setUploading] = useState(false);

  const handleFileSelect = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    try {
      setUploading(true);
      
      // Create FormData for file upload
      const formData = new FormData();
      files.forEach(file => {
        formData.append('files', file);
      });

      // Upload files to backend
      const response = await axios.post(`${API_BASE}/uploads`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      // Add uploaded files to attachments
      const newAttachments = response.data.files.map(file => ({
        fileName: file.fileName,
        filePath: file.filePath,
        size: file.size
      }));
      
      if (onChange) {
        onChange([...attachments, ...newAttachments]);
      }
    } catch (error) {
      console.error('Error uploading files:', error);
      alert('Failed to upload files: ' + (error.response?.data?.error || error.message));
    } finally {
      setUploading(false);
      // Reset file input
      e.target.value = '';
    }
  };

  const handleRemove = (index) => {
    const newAttachments = attachments.filter((_, i) => i !== index);
    if (onChange) {
      onChange(newAttachments);
    }
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700">
        Attachments
      </label>
      <input
        type="file"
        multiple
        onChange={handleFileSelect}
        disabled={uploading}
        className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 disabled:opacity-50"
      />
      {uploading && (
        <p className="text-xs text-blue-600">Uploading files...</p>
      )}
      {attachments.length > 0 && (
        <div className="mt-2 space-y-1">
          {attachments.map((attachment, index) => (
            <div key={index} className="flex items-center justify-between p-2 bg-gray-50 rounded">
              <span className="text-sm text-gray-700">{attachment.fileName}</span>
              <span className="text-xs text-gray-500">
                {formatFileSize(attachment.size || attachment.file?.size || 0)}
              </span>
              <button
                onClick={() => handleRemove(index)}
                className="text-red-600 hover:text-red-800 text-sm"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-gray-500">Maximum file size: 25MB per attachment</p>
    </div>
  );
}

