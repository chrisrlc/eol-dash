// Configuration file for repositories to monitor
// Copy this file to config.js and add your repositories

const REPOSITORIES = [
    {
        name: "Example Rails App",
        owner: "rails",
        repo: "rails",
        branch: "main",
        path: "",  // Path to project directory (empty string for root, or e.g., "myapp/")
        dockerfile: "Dockerfile"  // Optional: path to Dockerfile for Debian version checking
    },
    // Add your repositories here following this format:
    // {
    //     name: "My App Name",
    //     owner: "github-username",
    //     repo: "repository-name",
    //     branch: "main",  // or "master"
    //     path: "subdirectory/",  // Path to Rails app (use "" for root)
    //     dockerfile: "path/to/Dockerfile"  // Optional: for Debian version detection
    // },
];
