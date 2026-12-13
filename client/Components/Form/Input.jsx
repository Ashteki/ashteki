import React from 'react';

function Input({
    name,
    label,
    labelClass,
    fieldClass,
    type,
    placeholder,
    value,
    onChange,
    onBlur,
    autoFocus,
    maxLength,
    error,
    noGroup,
    children
}) {
    const inputControl = (
        <div>
            <label htmlFor={name} className={labelClass + ' control-label'}>
                {label}
            </label>
            <div className={fieldClass}>
                <input
                    name={name}
                    type={type}
                    className={error ? 'form-control is-invalid' : 'form-control'}
                    id={name}
                    placeholder={placeholder}
                    value={value}
                    onChange={onChange}
                    onBlur={onBlur}
                    autoFocus={autoFocus}
                    maxLength={maxLength}
                />
                {error ? <span className='text-danger'>{error}</span> : null}
            </div>
            {children}
        </div>
    );

    if (noGroup) {
        return inputControl;
    }

    return <div className='form-group'>{inputControl}</div>;
}

Input.displayName = 'Input';

export default Input;
