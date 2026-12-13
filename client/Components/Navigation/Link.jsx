import React from 'react';
import PropTypes from 'prop-types';
import { Link as RouterLink } from 'react-router-dom';

const isExternalLink = (href) =>
    !href ||
    href.startsWith('#') ||
    href.startsWith('mailto:') ||
    href.startsWith('tel:') ||
    /^https?:\/\//i.test(href);

// Other props (onClick and the like from react-bootstrap's Nav.Link and NavDropdown.Item) are
// passed on, so picking an item closes its dropdown and the collapsed navbar menu.
const Link = React.forwardRef(({ children, href, ...props }, ref) => {
    if (isExternalLink(href)) {
        return (
            <a ref={ref} href={href} {...props}>
                {children}
            </a>
        );
    }

    return (
        <RouterLink ref={ref} to={href} {...props}>
            {children}
        </RouterLink>
    );
});

Link.displayName = 'Link';

Link.propTypes = {
    children: PropTypes.oneOfType([PropTypes.string, PropTypes.node]),
    className: PropTypes.string,
    href: PropTypes.string
};

export default Link;
