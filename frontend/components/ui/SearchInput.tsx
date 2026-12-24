"use client";
import "../dashboard.css";
import Icon from "./Icon";
type SearchInputProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};
export default function SearchInput({
  label,
  value,
  onChange,
  placeholder = "Search",
}: SearchInputProps) {
  return (
    <label className="flex items-center bg-[#fcfcfc] rounded-lg gap-2 px-4 w-full sm:w-[204px] h-10 shadow-xs">
      <Icon name="Search" />
      <input
        className="min-w-0 flex-1 text-base sm:text-lg"
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
