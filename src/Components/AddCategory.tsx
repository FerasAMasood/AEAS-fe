import { useState } from "react";
import { categoriesNames } from "../constants";

const AddCategory = ({
  categoriesKeys,
  categorySelected,
}: {
  categoriesKeys: Array<{ key: string; label: string }>;
  categorySelected: (cat: string) => void;
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>();

  const handleCategorySelection = (key: string) => {
    setSelectedCategory(key);
    categorySelected(key);
  };

  return (
    <div>
      {/* Dropdown */}
      <select
      style={{opacity:0}}
        onChange={(e) => {
          setSelectedCategory(e?.target?.value);
        }}
      >
        {categoriesKeys.map((category) => (
          <option key={category.key} value={category.key}>
            {category.label}
          </option>
        ))}
      </select>

      {/* Buttons generated from categories */}
      <div style={{ marginTop: "20px", display: "flex", gap: "10px" }}>
        {categoriesKeys.map((category) => (
          <button
            key={category.key}
            style={{
              backgroundColor: "#d3d3d3", // Light gray for button appearance
              border: "1px solid #000", // Border for a cleaner look
              padding: "25px 25px",
              cursor: "pointer",
            }}
            onClick={() => handleCategorySelection(category.key)}
          >
            {category.label}
          </button>
        ))}
      </div>

      {/* Add Category button */}
      <button
        style={{ marginTop: "20px" }}
        onClick={() =>
          categorySelected(selectedCategory || categoriesKeys[0].key)
        }
      >
        Add Category
      </button>
    </div>
  );
};

export default AddCategory;
