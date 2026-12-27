/**
 * A database URL that is safe to print: without its username and password. It hides everything up
 * to the last @, as a password that should have been escaped can have a / or @ in it.
 */
module.exports = (url) => url.replace(/\/\/.*@/, '//<credentials>@');
