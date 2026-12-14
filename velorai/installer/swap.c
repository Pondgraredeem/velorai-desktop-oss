// Both roots must exist on the same volume. Never fall back to unlink/rename.
#include <stdio.h>
#include <sys/stat.h>
#include <unistd.h>
int main(int argc, char **argv) {
    struct stat target, staged;
    if (argc != 3 || lstat(argv[1], &target) || lstat(argv[2], &staged)
        || !S_ISDIR(target.st_mode) || !S_ISDIR(staged.st_mode)
        || target.st_uid != getuid() || staged.st_uid != getuid()
        || target.st_dev != staged.st_dev) return 1;
    if (renamex_np(argv[1], argv[2], RENAME_SWAP)) {
        perror("Update swap");
        return 2;
    }
    return 0;
}
