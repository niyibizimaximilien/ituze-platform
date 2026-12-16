export type FormState = {
  error?: string | null;
  fieldErrors?: Record<string, string>;
  message?: string | null;
  values?: Record<string, string>;
};

export const initialFormState: FormState = {};
