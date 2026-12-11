"""Reproduce release 181's reviewed Firestore rules in a local staging directory.
Inputs: a checkout of 896100a... (firestore-owner.rules) and a checkout of
5323b293... (.github/release). Does not access Firebase or publish anything.
"""
import argparse
import pathlib
import shutil
import subprocess
import sys
import tempfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('baseline',type=pathlib.Path)
parser.add_argument('release_scripts',type=pathlib.Path)
parser.add_argument('output',type=pathlib.Path)
args=parser.parse_args()
if args.output.exists():
    parser.error('Output must be a new file')
scripts=args.release_scripts.resolve()
def run(name,path):
    subprocess.run([sys.executable,str(scripts/(name+'.py')),str(path)],check=True)
with tempfile.TemporaryDirectory(prefix='toss-rules-') as folder:
    main=pathlib.Path(folder)/'firestore-owner.rules'
    shutil.copyfile(args.baseline,main)
    for name in ('advance-teacher-workspace-rules','advance-reusable-workspace-rules','advance-public-school-rules','advance-teacher-pay-rules','advance-staff-pay-rules'):
        run(name,main)
    pre=pathlib.Path(folder)/'pre-completion.rules'
    shutil.copyfile(main,pre)
    for name in ('advance-annual-storage-rules-v1','advance-salary-policy-rules'):
        run(name,pre)
    for name in ('advance-annual-storage-rules','advance-salary-policy-rules','advance-payroll-completion-rules','advance-employment-private-rules'):
        run(name,main)
    args.output.write_bytes(main.read_bytes())
