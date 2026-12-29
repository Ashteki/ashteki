## Development Process Guidelines
### Introduction

These notes are intended for an entry level developer who wishes to contribute to the ashteki code base.

### Tools

You will need a github account, from which you can fork the code from the main repository. Branch the code in your repository to a development/feature branch so that your main branch can keep up with the main repository's updates and you can develop your features separately.

VSCode installed on your computer is a useful tool for viewing the code base. With the appropriate feature branch selected, you can make edits to files, and then save them. 

### Debugging

VSCode allows you to set breakpoints within the code and inspect the data elements that are available at that point.

### Functional Testing

Running 
```
npm test
```
from the repository root directory in a terminal prompt on your computer, or from inside VScode terminal will perform functional tests. 

You can also check your change by playing a test game on your computer: the [README](../README.md#run-the-site) explains how to run the site. After a change to the server, the cards or the config files, restart the lobby and the game node.

Card data and precon decks need no import: the lobby reads them from `data/cards/` and `data/decks/` when it starts.

### Committing Changes and Pull Requests

Once you are happy with your changes, commit them in VSCode. If the commit fixes a particular bug (e.g. #123) in the main repository, write 'fixes #123' (or fix, fixed, resolves or close) in your commit message then when  merge the pull request GitHub will link and close the issue that you are talking about. Synch to your Github repository, and from Github you can navigate to the main repository and make a Pull Request to have your changes incorporated into the main code base. Don't make new commits on that branch until the pull request has been resolved as your pull request will update automatically with the commits.

### JavaScript Notes

In JavaScript, context is the equivalent of self to reference the object.
Sometime during testing of a new card, creating a separate method that is called from the problematic section of the method that you are building (e.g. Copycat) will allow you to set a breakpoint to inspect the data available at that point in the code. Another method of resolving problematic code is to specify the functional tests so that you can rapidly test code changes to see if they reduce the number of issues. 
