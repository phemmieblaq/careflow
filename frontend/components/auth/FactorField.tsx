export default function FactorField({
  setup = false,
  optional = false,
}: {
  setup?: boolean;
  optional?: boolean;
}) {
  return (
    <label className="grid gap-2">
      {setup ? "Six-digit code" : "Authenticator or backup code"}
      <input
        name="factor"
        type="text"
        inputMode={setup ? "numeric" : "text"}
        autoComplete="one-time-code"
        spellCheck={false}
        autoCapitalize="none"
        required={!optional}
        pattern={setup ? "[0-9]{6}" : "[0-9]{6}|[a-f0-9]{20}"}
        maxLength={setup ? 6 : 20}
        placeholder={setup ? "000000" : "Six digits or a backup code"}
      />
    </label>
  );
}
