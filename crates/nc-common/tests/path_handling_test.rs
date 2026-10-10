use std::ffi::OsStr;
use std::path::Path;

#[test]
fn test_path_non_utf8_handling() {
    // This test simulates a non-UTF8 path and ensures the loader handles it gracefully
    // instead of panicking.
    
    #[cfg(unix)]
    {
        use std::os::unix::ffi::OsStrExt;
        // Construct an invalid UTF-8 sequence (0xFF is invalid in UTF-8)
        let bytes = b"invalid_path_\xff";
        let invalid_os_str = OsStr::from_bytes(bytes);
        let path = Path::new(invalid_os_str);
        
        // We expect an error, but NOT a panic.
        // We use AicLoader::from_path directly as it is the base
        let result = nc_common::loader::AicLoader::from_path(path);
        
        // It should fail because the file doesn't exist, OR because of encoding if it tries to print it.
        // But crucially, it MUST NOT panic.
        match result {
            Ok(_) => panic!("Should have failed to open non-existent file"),
            Err(e) => {
                // If the error message contains the path, ensure it doesn't panic during formatting
                let msg = e.to_string();
                println!("Got expected error: {}", msg);
                // "Cannot open AIC file" is what we expect from loader.rs source
                assert!(msg.contains("Cannot open AIC file") || msg.contains("No such file"));
            }
        }
    }

    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        // Construct a path that is valid UTF-16 but not valid UTF-8 if converted?
        // Actually, on Windows, OsStr is WTF-16.
        // We can just try a path that doesn't exist to ensure no panic.
        let path = Path::new("test_invalid_path_windows");
        let result = nc_common::loader::AicLoader::from_path(path);
        assert!(result.is_err());
    }
}
