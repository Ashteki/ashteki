const formFields = require('../../client/Components/Form/formFields.json');

describe('Form validation schemas', function () {
    let buildFormSchema;

    beforeAll(async function () {
        ({ buildFormSchema } = await import('../../client/Components/Form/formSchema.mjs'));
    });

    // Returns { field: first error message } for the values, as formik shows them
    async function errorsFor(formName, values) {
        try {
            await buildFormSchema(formFields[formName]).validate(values, { abortEarly: false });
            return {};
        } catch (error) {
            const errors = {};
            for (const inner of error.inner) {
                errors[inner.path] = errors[inner.path] || inner.message;
            }

            return errors;
        }
    }

    describe('register', function () {
        const valid = {
            username: 'player_1',
            email: 'someone@example.com',
            password: 'secret1',
            password1: 'secret1'
        };

        it('accepts valid details', async function () {
            expect(await errorsFor('register', valid)).toEqual({});
        });

        it('requires every field', async function () {
            expect(
                await errorsFor('register', {
                    username: '',
                    email: '',
                    password: '',
                    password1: ''
                })
            ).toEqual({
                username: 'You must specify a username',
                email: 'You must specify an email address',
                password: 'You must specify a password',
                password1: 'You must confirm your password'
            });
        });

        it('checks the username length and characters', async function () {
            const lengthMessage =
                'Username must be at least 3 characters and no more than 15 characters long';

            expect((await errorsFor('register', { ...valid, username: 'ab' })).username).toBe(
                lengthMessage
            );
            expect(
                (await errorsFor('register', { ...valid, username: 'a'.repeat(16) })).username
            ).toBe(lengthMessage);
            expect((await errorsFor('register', { ...valid, username: 'bad name' })).username).toBe(
                'Usernames must only use the characters a-z, 0-9, _ and -'
            );
        });

        it('checks the email address', async function () {
            expect((await errorsFor('register', { ...valid, email: 'not-an-email' })).email).toBe(
                'Please enter a valid email address'
            );
        });

        it('needs a password of at least 6 characters, entered twice', async function () {
            expect(
                (await errorsFor('register', { ...valid, password: 'abc', password1: 'abc' }))
                    .password
            ).toBe('Password must be at least 6 characters');
            expect(
                (await errorsFor('register', { ...valid, password1: 'different' })).password1
            ).toBe('The passwords you have entered do not match');
        });
    });

    describe('resetpassword', function () {
        it('needs matching passwords of at least 6 characters', async function () {
            expect(
                await errorsFor('resetpassword', { password: 'secret1', password1: 'secret1' })
            ).toEqual({});
            expect(
                await errorsFor('resetpassword', { password: 'secret1', password1: 'secret2' })
            ).toEqual({ password1: 'The passwords you have entered do not match' });
        });
    });

    describe('banlistAdmin', function () {
        it('requires an ip address', async function () {
            expect(await errorsFor('banlistAdmin', { ip: '' })).toEqual({
                ip: 'Please enter the Ip address'
            });
            expect(await errorsFor('banlistAdmin', { ip: '1.2.3.4' })).toEqual({});
        });
    });

    it('translates the messages', async function () {
        const schema = buildFormSchema(formFields.banlistAdmin, (message) => `[${message}]`);

        await expectAsync(schema.validate({ ip: '' })).toBeRejectedWith(
            jasmine.objectContaining({ message: '[Please enter the Ip address]' })
        );
    });
});
