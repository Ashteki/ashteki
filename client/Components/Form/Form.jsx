import React, { useMemo } from 'react';
import { Formik } from 'formik';

import Input from './Input.jsx';
import formFields from './formFields.json';
import { buildFormSchema } from './formSchema.mjs';

function Form({ name, onSubmit, apiLoading, buttonClass, buttonText, children }) {
    const fields = formFields[name];
    const schema = useMemo(() => buildFormSchema(fields), [fields]);
    const initialValues = useMemo(
        () => Object.fromEntries(fields.map((field) => [field.name, ''])),
        [fields]
    );

    return (
        <Formik
            initialValues={initialValues}
            validationSchema={schema}
            onSubmit={(values) => onSubmit && onSubmit(values)}
        >
            {(formProps) => (
                <form className='form form-horizontal' noValidate onSubmit={formProps.handleSubmit}>
                    {fields.map((field) => (
                        <Input
                            key={field.name}
                            name={field.name}
                            label={field.label}
                            placeholder={field.placeholder}
                            maxLength={field.maxLength}
                            fieldClass={field.fieldClass}
                            labelClass={field.labelClass}
                            type={field.inputType}
                            onChange={formProps.handleChange}
                            onBlur={formProps.handleBlur}
                            value={formProps.values[field.name]}
                            error={formProps.touched[field.name] && formProps.errors[field.name]}
                        />
                    ))}
                    {children}
                    <div className='form-group'>
                        <div className={buttonClass || 'col-sm-offset-4 col-sm-3'}>
                            <button type='submit' className='btn btn-primary' disabled={apiLoading}>
                                {buttonText || 'Submit'}{' '}
                                {apiLoading ? <span className='spinner button-spinner' /> : null}
                            </button>
                        </div>
                    </div>
                </form>
            )}
        </Formik>
    );
}

Form.displayName = 'Form';

export default Form;
